export type WorkspaceId = 'mutual' | 'ta' | 'office';
export type TaSubTab = 'generator' | 'calendar' | 'history' | 'train-status' | 'rules';
export type OfficeSubTab = 'draft' | 'notesheet' | 'templates' | 'history' | 'settings';

export const DEFAULT_WORKSPACE_STORAGE_KEY = 'irmutual_default_workspace';
export const WORKSPACE_DISCOVERY_DISMISSED_KEY = 'irmutual_suite_tour_dismissed_v1';

export interface WorkspaceDefinition {
  id: WorkspaceId;
  name: string;
  nameHi: string;
  shortName: string;
  shortNameHi: string;
  tagline: string;
  taglineHi: string;
  defaultTab: 'explore' | 'ta-studio' | 'office-letters';
  path: '/' | '/ta-calculator' | '/office-letters';
  shortcut: 'Alt+1' | 'Alt+2' | 'Alt+3';
  accentHex: string;
  dotClass: string;
  pillActiveClass: string;
  ctaClass: string;
}

export const WORKSPACES: WorkspaceDefinition[] = [
  {
    id: 'mutual',
    name: 'Mutual Transfer',
    nameHi: 'म्यूचुअल ट्रांसफर',
    shortName: 'Mutual Transfer',
    shortNameHi: 'म्यूचुअल',
    tagline: 'Direct, 3-Way/4-Way Swaps, Zone Analytics & Forms',
    taglineHi: 'डायरेक्ट, 3-वे/4-वे मैच, ज़ोन विश्लेषण व फॉर्म',
    defaultTab: 'explore',
    path: '/',
    shortcut: 'Alt+1',
    accentHex: '#0D6B5E',
    dotClass: 'bg-[#0D6B5E] dark:bg-teal-400',
    pillActiveClass:
      'bg-[#E4F2ED] dark:bg-teal-500/20 border border-[#0D6B5E]/20 dark:border-teal-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]',
    ctaClass: 'bg-[#C85A26] hover:opacity-90 text-white',
  },
  {
    id: 'ta',
    name: 'TA & Contingency',
    nameHi: 'TA व कंटीजेंसी',
    shortName: 'TA & Cont.',
    shortNameHi: 'TA बिल',
    tagline: 'G.A. 31 / WR Bills, Calendar, Presets & Receipt Vault',
    taglineHi: 'G.A. 31 / WR बिल, कैलेंडर, प्रीसेट व रसीद वॉल्ट',
    defaultTab: 'ta-studio',
    path: '/ta-calculator',
    shortcut: 'Alt+2',
    accentHex: '#C85A26',
    dotClass: 'bg-[#C85A26] dark:bg-amber-400',
    pillActiveClass:
      'bg-[#FAEBE2] dark:bg-amber-500/20 border border-[#C85A26]/25 dark:border-amber-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]',
    ctaClass: 'bg-[#C85A26] hover:opacity-90 text-white',
  },
  {
    id: 'office',
    name: 'Office Letters',
    nameHi: 'ऑफिस लेटर',
    shortName: 'Office Letters',
    shortNameHi: 'लेटर / डाक',
    tagline: 'Rajbhasha Letters, Note-Sheets (DFA) & IW/OW Dak Register',
    taglineHi: 'राजभाषा पत्र, टिप्पणी शीट (DFA) व डाक रजिस्टर',
    defaultTab: 'office-letters',
    path: '/office-letters',
    shortcut: 'Alt+3',
    accentHex: '#1E3A5F',
    dotClass: 'bg-[#1E3A5F] dark:bg-sky-400',
    pillActiveClass:
      'bg-[#E6EEF7] dark:bg-sky-500/20 border border-[#1E3A5F]/20 dark:border-sky-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]',
    ctaClass: 'bg-[#1E3A5F] hover:bg-[#17304f] text-white dark:bg-sky-600 dark:hover:bg-sky-500',
  },
];

const LEGAL_OR_SHARED_TABS = new Set([
  'about',
  'pricing',
  'privacy',
  'terms',
  'disclaimer',
  'contact',
  'architecture',
]);

export function isValidWorkspaceId(val: unknown): val is WorkspaceId {
  return val === 'mutual' || val === 'ta' || val === 'office';
}

export function getWorkspaceDef(id: WorkspaceId): WorkspaceDefinition {
  return WORKSPACES.find((w) => w.id === id) || WORKSPACES[0];
}

export function getStoredDefaultWorkspace(): WorkspaceId {
  try {
    if (typeof window === 'undefined') return 'mutual';
    const raw = window.localStorage.getItem(DEFAULT_WORKSPACE_STORAGE_KEY);
    return isValidWorkspaceId(raw) ? raw : 'mutual';
  } catch {
    return 'mutual';
  }
}

export function setStoredDefaultWorkspace(id: WorkspaceId): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(DEFAULT_WORKSPACE_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

export function inferWorkspaceFromTab(tab: string, fallback: WorkspaceId = 'mutual'): WorkspaceId {
  if (tab === 'ta-studio') return 'ta';
  if (tab === 'office-letters') return 'office';
  if (LEGAL_OR_SHARED_TABS.has(tab)) return fallback;
  return 'mutual';
}
