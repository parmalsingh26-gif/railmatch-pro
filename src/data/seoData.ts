import { RAILWAY_ZONES } from './railwayMasterData';

export function toSlug(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const SEO_ZONES = RAILWAY_ZONES.map((z) => ({
  code: z.code,
  name: z.name,
  slug: toSlug(z.name),
}));

export const SEO_DIVISIONS: Array<{ name: string; zoneCode: string; slug: string }> = [
  { name: 'Jaipur', zoneCode: 'NWR', slug: 'jaipur' },
  { name: 'Ajmer', zoneCode: 'NWR', slug: 'ajmer' },
  { name: 'Jodhpur', zoneCode: 'NWR', slug: 'jodhpur' },
  { name: 'Bikaner', zoneCode: 'NWR', slug: 'bikaner' },
  { name: 'Kota', zoneCode: 'WCR', slug: 'kota' },
  { name: 'Bhopal', zoneCode: 'WCR', slug: 'bhopal' },
  { name: 'Jabalpur', zoneCode: 'WCR', slug: 'jabalpur' },
  { name: 'Bhavnagar', zoneCode: 'WR', slug: 'bhavnagar' },
  { name: 'Ahmedabad', zoneCode: 'WR', slug: 'ahmedabad' },
  { name: 'Vadodara', zoneCode: 'WR', slug: 'vadodara' },
  { name: 'Rajkot', zoneCode: 'WR', slug: 'rajkot' },
  { name: 'Ratlam', zoneCode: 'WR', slug: 'ratlam' },
  { name: 'Mumbai Central', zoneCode: 'WR', slug: 'mumbai-central' },
  { name: 'Mumbai', zoneCode: 'CR', slug: 'mumbai' },
  { name: 'Pune', zoneCode: 'CR', slug: 'pune' },
  { name: 'Nagpur', zoneCode: 'CR', slug: 'nagpur' },
  { name: 'Bhusaval', zoneCode: 'CR', slug: 'bhusaval' },
  { name: 'Solapur', zoneCode: 'CR', slug: 'solapur' },
  { name: 'Delhi', zoneCode: 'NR', slug: 'delhi' },
  { name: 'Ambala', zoneCode: 'NR', slug: 'ambala' },
  { name: 'Moradabad', zoneCode: 'NR', slug: 'moradabad' },
  { name: 'Firozpur', zoneCode: 'NR', slug: 'firozpur' },
  { name: 'Lucknow', zoneCode: 'NR', slug: 'lucknow' },
  { name: 'Prayagraj', zoneCode: 'NCR', slug: 'prayagraj' },
  { name: 'Agra', zoneCode: 'NCR', slug: 'agra' },
  { name: 'Jhansi', zoneCode: 'NCR', slug: 'jhansi' },
  { name: 'Varanasi', zoneCode: 'NER', slug: 'varanasi' },
  { name: 'Izzatnagar', zoneCode: 'NER', slug: 'izzatnagar' },
  { name: 'Danapur', zoneCode: 'ECR', slug: 'danapur' },
  { name: 'Dhanbad', zoneCode: 'ECR', slug: 'dhanbad' },
  { name: 'Pt. Deen Dayal Upadhyaya', zoneCode: 'ECR', slug: 'ddu-mughalsarai' },
  { name: 'Samastipur', zoneCode: 'ECR', slug: 'samastipur' },
  { name: 'Sonpur', zoneCode: 'ECR', slug: 'sonpur' },
  { name: 'Howrah', zoneCode: 'ER', slug: 'howrah' },
  { name: 'Sealdah', zoneCode: 'ER', slug: 'sealdah' },
  { name: 'Asansol', zoneCode: 'ER', slug: 'asansol' },
  { name: 'Malda', zoneCode: 'ER', slug: 'malda' },
  { name: 'Kharagpur', zoneCode: 'SER', slug: 'kharagpur' },
  { name: 'Ranchi', zoneCode: 'SER', slug: 'ranchi' },
  { name: 'Chakradharpur', zoneCode: 'SER', slug: 'chakradharpur' },
  { name: 'Khurda Road', zoneCode: 'ECoR', slug: 'khurda-road' },
  { name: 'Sambalpur', zoneCode: 'ECoR', slug: 'sambalpur' },
  { name: 'Bilaspur', zoneCode: 'SECR', slug: 'bilaspur' },
  { name: 'Raipur', zoneCode: 'SECR', slug: 'raipur' },
  { name: 'Secunderabad', zoneCode: 'SCR', slug: 'secunderabad' },
  { name: 'Hyderabad', zoneCode: 'SCR', slug: 'hyderabad' },
  { name: 'Vijayawada', zoneCode: 'SCR', slug: 'vijayawada' },
  { name: 'Visakhapatnam', zoneCode: 'SCoR', slug: 'visakhapatnam' },
  { name: 'Chennai', zoneCode: 'SR', slug: 'chennai' },
  { name: 'Madurai', zoneCode: 'SR', slug: 'madurai' },
  { name: 'Salem', zoneCode: 'SR', slug: 'salem' },
  { name: 'Thiruvananthapuram', zoneCode: 'SR', slug: 'thiruvananthapuram' },
  { name: 'Bengaluru', zoneCode: 'SWR', slug: 'bengaluru' },
  { name: 'Mysuru', zoneCode: 'SWR', slug: 'mysuru' },
  { name: 'Hubballi', zoneCode: 'SWR', slug: 'hubballi' },
  { name: 'Katihar', zoneCode: 'NFR', slug: 'katihar' },
  { name: 'Lumding', zoneCode: 'NFR', slug: 'lumding' },
  { name: 'Gorakhpur', zoneCode: 'NER', slug: 'gorakhpur' },
  { name: 'Lucknow NER', zoneCode: 'NER', slug: 'lucknow-ner' },
  { name: 'Guntur', zoneCode: 'SCR', slug: 'guntur' },
  { name: 'Guntakal', zoneCode: 'SCR', slug: 'guntakal' },
  { name: 'Nanded', zoneCode: 'SCR', slug: 'nanded' },
  { name: 'Palakkad', zoneCode: 'SR', slug: 'palakkad' },
  { name: 'Tiruchirappalli', zoneCode: 'SR', slug: 'tiruchirappalli' },
  { name: 'Tinsukia', zoneCode: 'NFR', slug: 'tinsukia' },
  { name: 'Rangiya', zoneCode: 'NFR', slug: 'rangiya' },
  { name: 'Alipurduar', zoneCode: 'NFR', slug: 'alipurduar' },
  { name: 'Adra', zoneCode: 'SER', slug: 'adra' },
];

export const SEO_POSTS: Array<{ name: string; query: string; slug: string; gp: string }> = [
  { name: 'ALP (Assistant Loco Pilot)', query: 'ALP 1900', slug: 'alp', gp: '1900' },
  { name: 'Trackman / Track Maintainer', query: 'Trackman 1800', slug: 'trackman', gp: '1800' },
  { name: 'Station Master (SM / ASM)', query: 'Station Master 4200', slug: 'station-master', gp: '4200' },
  { name: 'Technician III', query: 'Technician 1900', slug: 'technician', gp: '1900' },
  { name: 'Pointsman', query: 'Pointsman 1800', slug: 'pointsman', gp: '1800' },
  { name: 'Train Manager (Goods Guard)', query: 'Goods Guard 2800', slug: 'goods-guard', gp: '2800' },
  { name: 'Ticket Clerk / CCTC', query: 'Ticket Clerk', slug: 'cctc-ticket-clerk', gp: '2000' },
  { name: 'Junior Engineer (JE)', query: 'Junior Engineer 4200', slug: 'junior-engineer', gp: '4200' },
  { name: 'Senior Clerk', query: 'Senior Clerk 2800', slug: 'senior-clerk', gp: '2800' },
  { name: 'TTE', query: 'TTE 2400', slug: 'tte', gp: '2400' },
  { name: 'Signal Maintainer (ESM)', query: 'Signal Maintainer 1900', slug: 'signal-maintainer', gp: '1900' },
  { name: 'RPF Constable', query: 'Constable RPF 2000', slug: 'rpf-constable', gp: '2000' },
  { name: 'Nursing Officer', query: 'Nursing Officer 4600', slug: 'nursing-officer', gp: '4600' },
  { name: 'Loco Pilot', query: 'Loco Pilot 4200', slug: 'loco-pilot', gp: '4200' },
  { name: 'Group D / Helper / Assistant', query: 'Helper 1800', slug: 'group-d-helper', gp: '1800' },
  { name: 'Junior Clerk / JAA', query: 'Junior Clerk 1900', slug: 'junior-clerk', gp: '1900' },
  { name: 'Senior Section Engineer (SSE)', query: 'SSE 4600', slug: 'sse', gp: '4600' },
  { name: 'Commercial Clerk / ECRC', query: 'Commercial Clerk 2000', slug: 'commercial-clerk', gp: '2000' },
];

export const SEO_CORRIDORS: Array<{ label: string; from: string; to: string; slug: string }> = [
  { label: 'Kota to Jaipur Mutual Transfer', from: 'Kota', to: 'Jaipur', slug: 'kota-to-jaipur' },
  { label: 'Bhavnagar to Jaipur Mutual Transfer', from: 'Bhavnagar', to: 'Jaipur', slug: 'bhavnagar-to-jaipur' },
  { label: 'Ahmedabad to Jaipur Mutual Transfer', from: 'Ahmedabad', to: 'Jaipur', slug: 'ahmedabad-to-jaipur' },
  { label: 'Bhopal to Jaipur Mutual Transfer', from: 'Bhopal', to: 'Jaipur', slug: 'bhopal-to-jaipur' },
  { label: 'Delhi to Lucknow Mutual Transfer', from: 'Delhi', to: 'Lucknow', slug: 'delhi-to-lucknow' },
  { label: 'Mumbai to Patna Mutual Transfer', from: 'Mumbai', to: 'Patna', slug: 'mumbai-to-patna' },
  { label: 'Mumbai to Jaipur Mutual Transfer', from: 'Mumbai', to: 'Jaipur', slug: 'mumbai-to-jaipur' },
  { label: 'Ahmedabad to Ratlam Mutual Transfer', from: 'Ahmedabad', to: 'Ratlam', slug: 'ahmedabad-to-ratlam' },
  { label: 'Pune to Bengaluru Mutual Transfer', from: 'Pune', to: 'Bengaluru', slug: 'pune-to-bengaluru' },
  { label: 'Chennai to Secunderabad Mutual Transfer', from: 'Chennai', to: 'Secunderabad', slug: 'chennai-to-secunderabad' },
  { label: 'Howrah to Varanasi Mutual Transfer', from: 'Howrah', to: 'Varanasi', slug: 'howrah-to-varanasi' },
  { label: 'Lucknow to Patna Mutual Transfer', from: 'Lucknow', to: 'Patna', slug: 'lucknow-to-patna' },
  { label: 'Ajmer to Jaipur Mutual Transfer', from: 'Ajmer', to: 'Jaipur', slug: 'ajmer-to-jaipur' },
  { label: 'Vadodara to Kota Mutual Transfer', from: 'Vadodara', to: 'Kota', slug: 'vadodara-to-kota' },
  { label: 'Nagpur to Bhopal Mutual Transfer', from: 'Nagpur', to: 'Bhopal', slug: 'nagpur-to-bhopal' },
  { label: 'Delhi to Patna Mutual Transfer', from: 'Delhi', to: 'Patna', slug: 'delhi-to-patna' },
  { label: 'Jaipur to Delhi Mutual Transfer', from: 'Jaipur', to: 'Delhi', slug: 'jaipur-to-delhi' },
  { label: 'Lucknow to Delhi Mutual Transfer', from: 'Lucknow', to: 'Delhi', slug: 'lucknow-to-delhi' },
  { label: 'Patna to Delhi Mutual Transfer', from: 'Patna', to: 'Delhi', slug: 'patna-to-delhi' },
  { label: 'Gorakhpur to Delhi Mutual Transfer', from: 'Gorakhpur', to: 'Delhi', slug: 'gorakhpur-to-delhi' },
  { label: 'Varanasi to Delhi Mutual Transfer', from: 'Varanasi', to: 'Delhi', slug: 'varanasi-to-delhi' },
  { label: 'Mumbai to Lucknow Mutual Transfer', from: 'Mumbai', to: 'Lucknow', slug: 'mumbai-to-lucknow' },
  { label: 'Bengaluru to Patna Mutual Transfer', from: 'Bengaluru', to: 'Patna', slug: 'bengaluru-to-patna' },
  { label: 'Hyderabad to Patna Mutual Transfer', from: 'Hyderabad', to: 'Patna', slug: 'hyderabad-to-patna' },
  { label: 'Chennai to Patna Mutual Transfer', from: 'Chennai', to: 'Patna', slug: 'chennai-to-patna' },
  { label: 'Kolkata to Patna Mutual Transfer', from: 'Kolkata', to: 'Patna', slug: 'kolkata-to-patna' },
  { label: 'Jodhpur to Jaipur Mutual Transfer', from: 'Jodhpur', to: 'Jaipur', slug: 'jodhpur-to-jaipur' },
  { label: 'Bikaner to Jaipur Mutual Transfer', from: 'Bikaner', to: 'Jaipur', slug: 'bikaner-to-jaipur' },
  { label: 'Kota to Bhopal Mutual Transfer', from: 'Kota', to: 'Bhopal', slug: 'kota-to-bhopal' },
  { label: 'Rajkot to Jaipur Mutual Transfer', from: 'Rajkot', to: 'Jaipur', slug: 'rajkot-to-jaipur' },
];

export const SEO_FAQS: Array<{ question: string; answer: string }> = [
  {
    question: 'How to apply for Indian Railways Mutual Transfer online on HRMS?',
    answer: 'First find a compatible mutual transfer partner (same department, grade pay/pay level, and roster category). On the Indian Railways HRMS portal, submit your Inter-Railway or Inter-Division Mutual Transfer application under IREM Vol-I Para 226 with the partner HRMS ID, joint Annexure-A proforma, bottom seniority declaration, and obtain forwarding/NOC from your Controlling Officer and Sr. DPO.',
  },
  {
    question: 'What is a 3-Way Mutual Transfer Chain in Indian Railways?',
    answer: 'When no direct 1-to-1 swap is available (for example, Bhavnagar to Jaipur), a 3-way chain connects three employees in a closed loop: Employee A (Bhavnagar → Jaipur), Employee B (Jaipur → Kota), and Employee C (Kota → Bhavnagar). IRMutual automatically discovers 2-way, 3-way, and 4-way chain matches and lets you print the joint 3-way proforma as PDF.',
  },
  {
    question: 'Can SC/ST employees do mutual transfer with UR/OBC employees?',
    answer: 'Under Railway Board circulars (RBE 131/2017 and RBE 22/2018), mutual transfer is normally permitted within the same reservation roster (SC to SC, ST to ST, UR/OBC to UR/OBC), unless the reserved category employee was appointed against an unreserved (UR) merit vacancy.',
  },
  {
    question: 'What is the Bottom Seniority rule and can mutual transfer be cancelled?',
    answer: 'Both employees lose seniority and take the seniority of the junior-most among them or the bottom of the relevant grade in the new unit (IREM Para 226). Under RBE 08/2019, once the mutual transfer order is issued, neither employee is permitted to backtrack or withdraw.',
  },
  {
    question: 'Where can I download Indian Railways Mutual Transfer Annexure-A Proforma PDF?',
    answer: 'Open the Forms & Proformas section on IRMutual to generate and export 7 ready-to-print A4 PDF documents in English or Hindi, including Joint Annexure-A Proforma, IREM Para 226 Undertaking, Reversion Consent Letter, 3-Way Chain Declaration, NOC/Vigilance Request, Quarter Surrender Declaration, and Spouse/PwBD Priority Letter.',
  },
  {
    question: 'Is IRMutual free for railway employees?',
    answer: 'Yes. Searching across all 18 zones and 70+ divisions, viewing live zone demand analytics, checking IREM Para 226 eligibility, and printing official mutual transfer PDF proformas are completely free. Create a free HRMS profile to unlock contacts and real-time WebRTC chat.',
  },
];

export const STATIC_SEO_PATHS: Array<{ path: string; priority: string; changefreq: string; tab: string }> = [
  { path: '/', priority: '1.0', changefreq: 'daily', tab: 'explore' },
  { path: '/directory', priority: '0.9', changefreq: 'daily', tab: 'search' },
  { path: '/matches', priority: '0.9', changefreq: 'daily', tab: 'matchmaker' },
  { path: '/zone-analytics', priority: '0.8', changefreq: 'daily', tab: 'heatmap' },
  { path: '/forms-proforma', priority: '0.9', changefreq: 'weekly', tab: 'forms' },
  { path: '/irem-rules', priority: '0.8', changefreq: 'monthly', tab: 'guide' },
  { path: '/eligibility-checker', priority: '0.8', changefreq: 'monthly', tab: 'rules' },
  { path: '/calculator', priority: '0.85', changefreq: 'monthly', tab: 'calculator' },
  { path: '/ta-calculator', priority: '0.9', changefreq: 'weekly', tab: 'ta-studio' },
  { path: '/office-letters', priority: '0.9', changefreq: 'weekly', tab: 'office-letters' },
  { path: '/about', priority: '0.7', changefreq: 'monthly', tab: 'about' },
  { path: '/pricing', priority: '0.8', changefreq: 'monthly', tab: 'pricing' },
  { path: '/privacy', priority: '0.6', changefreq: 'monthly', tab: 'privacy' },
  { path: '/terms', priority: '0.5', changefreq: 'monthly', tab: 'terms' },
  { path: '/disclaimer', priority: '0.5', changefreq: 'monthly', tab: 'disclaimer' },
  { path: '/contact', priority: '0.7', changefreq: 'monthly', tab: 'contact' },
];

export const STATIC_SEO_META: Record<string, { title: string; h1: string; description: string }> = {
  explore: {
    title: 'IRMutual — Indian Railways Mutual Transfer (All 18 Zones)',
    h1: 'Indian Railways Mutual Transfer Portal — All 18 Zones & 3-Way Chains',
    description: 'Find verified Indian Railways mutual transfer partners across 18 zones & 70+ divisions. Free 2-way & 3-way chains, live voice search & Annexure-A PDF forms.',
  },
  search: {
    title: 'Railway Mutual Transfer Directory — 3,400+ Active | IRMutual',
    h1: 'Indian Railways Mutual Transfer Directory (All 18 Zones)',
    description: 'Browse 3,400+ active mutual transfer requests across NWR, WR, WCR, NR, CR, ECR, ER, SR, SCR & all Indian Railways zones. Free search & 3-way chains.',
  },
  matchmaker: {
    title: '2-Way & 3-Way Mutual Transfer Chain Matches | IRMutual',
    h1: '2-Way, 3-Way & 4-Way Mutual Transfer Chain Finder',
    description: 'Automatically discover direct 1-to-1 mutual swaps and closed-loop 3-way & 4-way railway mutual transfer chains across all 18 zones.',
  },
  heatmap: {
    title: 'Live Railway Zone Demand Analytics — 18 Zones | IRMutual',
    h1: 'Live Zone Demand & Supply Analytics — Indian Railways',
    description: 'Explore live mutual transfer supply vs demand across all 18 Indian Railways zones, busiest divisions, top cadres, and popular corridors.',
  },
  forms: {
    title: 'Mutual Transfer Annexure-A Proforma PDF Forms | IRMutual',
    h1: 'Official Mutual Transfer Annexure-A Proforma & A4 PDF Forms Studio',
    description: 'Generate and print 7 official Indian Railways mutual transfer A4 PDF proformas in English & Hindi including Joint Annexure-A & 3-Way Chain forms.',
  },
  guide: {
    title: 'IREM Para 226 Mutual Transfer Rules & RBE Guide | IRMutual',
    h1: 'IREM Vol-I Para 226 Mutual Transfer Rules & Railway Board Circulars',
    description: 'Complete guide to Indian Railways mutual transfer rules: bottom seniority, SC/ST roster, reversion consent, RBE 131/2017, 08/2019 & HRMS process.',
  },
  rules: {
    title: 'Mutual Transfer Eligibility Checker (Para 226) | IRMutual',
    h1: 'Indian Railways Mutual Transfer Eligibility Checker',
    description: 'Check your mutual transfer eligibility instantly across department, grade pay, reservation roster, medical category & probation rules.',
  },
  calculator: {
    title: 'Railway Seniority & 7th CPC Pay Calculator | IRMutual',
    h1: 'Indian Railways Mutual Transfer Seniority, Roster & 7th CPC Pay Calculator',
    description: 'Calculate Para 310 bottom seniority placement, RBE 131/2017 roster compatibility, medical fitness & FR 15(a) reversion pay protection free.',
  },
  'ta-studio': {
    title: 'Railway TA & Contingency Bill Calculator (GA-31 & WR) | IRMutual',
    h1: 'Indian Railways 7th CPC TA & Contingency Bill Studio (G.A. 31 & WR)',
    description: 'Free Indian Railways Travelling Allowance (TA) and Contingency Bill Automator with 01.01.2024 DA≥50% rates and official G.A. 31 & Western Railway Excel, PDF, and ZIP downloads.',
  },
  'office-letters': {
    title: 'Railway Office Letter, Memo & Note Studio (Hindi/Eng) | IRMutual',
    h1: 'Indian Railways Official Letter, Memo, Note & Rajbhasha Drafting Studio',
    description: 'Draft formal Indian Railways Letters, Memos, Office Notes, Proposals, Circulars & D.O. Letters in Hindi, English or Bilingual format. Scan letters for Auto-Reply and export searchable A4 PDF & Word (.docx).',
  },
  about: {
    title: 'About IRMutual & Founding Team | Railway Workforce SaaS',
    h1: 'About IRMutual & Founding Team',
    description: 'Meet the co-founders building IRMutual in Jaipur, India — cloud SaaS for Indian Railways mutual transfers, 7th CPC TA bills & official bilingual correspondence.',
  },
  pricing: {
    title: 'Pricing & SaaS Business Model | IRMutual',
    h1: 'Pricing & Business Model — Transparent Freemium SaaS',
    description: 'Explore IRMutual Early Access free tier and planned Pro & Office Workspace SaaS plans for Indian Railways mutual transfers, TA billing & official drafting.',
  },
  privacy: {
    title: 'Privacy Policy — IRMutual (irmutual.in)',
    h1: 'Privacy Policy — IRMutual (irmutual.in)',
    description: 'Read how IRMutual protects employee privacy across mutual transfers, TA billing, and OCR drafting in alignment with India DPDP Act 2023 guidelines.',
  },
  terms: {
    title: 'Terms of Service — IRMutual (irmutual.in)',
    h1: 'Terms of Service — IRMutual (irmutual.in)',
    description: 'Terms of service governing IRMutual cloud SaaS tools for mutual transfer matching, TA & Contingency calculations, and official correspondence drafting.',
  },
  disclaimer: {
    title: 'Disclaimer — Independent Railway Portal | IRMutual',
    h1: 'Official Disclaimer — Independent Community Portal',
    description: 'IRMutual (irmutual.in) is an independent matching portal and is not affiliated with Indian Railways, Ministry of Railways, IRCTC, or HRMS.',
  },
  contact: {
    title: 'Contact & Support — Jaipur, India | IRMutual',
    h1: 'Contact, Support & Grievance Desk',
    description: 'Contact IRMutual support at support@irmutual.in for account help, data removal, Early Access team workspaces, or leadership verification.',
  },
};

export interface ResolvedSeoMeta {
  tab: string;
  query?: string;
  title: string;
  h1: string;
  description: string;
  canonicalPath: string;
  isKnown: boolean;
  noindex?: boolean;
  kind: 'static' | 'zone' | 'division' | 'post' | 'route' | 'legal' | 'app' | 'unknown';
  entityLabel?: string;
  zoneCode?: string;
  from?: string;
  to?: string;
  gp?: string;
  breadcrumbs: Array<{ name: string; path: string }>;
}

const APP_INTERNAL_ROUTES = new Set([
  '/dashboard',
  '/profile',
  '/chats',
  '/saved',
  '/history',
  '/suggestions',
  '/admin',
  '/login',
  '/register',
]);

const LEGAL_TABS = new Set(['about', 'pricing', 'privacy', 'terms', 'disclaimer', 'contact']);

function clampMetaTitle(raw: string): string {
  if (raw.length <= 64) return raw;
  return `${raw.slice(0, 61).trimEnd()}…`;
}

export function resolveSeoMetadataForPath(pathname: string): ResolvedSeoMeta {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';

  if (APP_INTERNAL_ROUTES.has(clean)) {
    const tabName = clean.slice(1);
    return {
      tab: tabName === 'login' || tabName === 'register' ? 'explore' : tabName,
      title: 'Account Workspace | IRMutual',
      h1: 'IRMutual Member Workspace',
      description: 'Sign in to manage your Indian Railways mutual transfer profile, match alerts, saved partners, and live chat on IRMutual.',
      canonicalPath: clean,
      isKnown: true,
      noindex: true,
      kind: 'app',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Account', path: clean },
      ],
    };
  }

  if (clean === '/privacy-policy') {
    const meta = STATIC_SEO_META.privacy;
    return {
      tab: 'privacy',
      title: clampMetaTitle(meta.title),
      h1: meta.h1,
      description: meta.description,
      canonicalPath: '/privacy',
      isKnown: true,
      kind: 'legal',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Privacy Policy', path: '/privacy' },
      ],
    };
  }

  const staticHit = STATIC_SEO_PATHS.find((s) => s.path === clean);
  if (staticHit && STATIC_SEO_META[staticHit.tab]) {
    const meta = STATIC_SEO_META[staticHit.tab];
    return {
      tab: staticHit.tab,
      title: clampMetaTitle(meta.title),
      h1: meta.h1,
      description: meta.description,
      canonicalPath: staticHit.path,
      isKnown: true,
      kind: LEGAL_TABS.has(staticHit.tab) ? 'legal' : 'static',
      breadcrumbs:
        staticHit.path === '/'
          ? [{ name: 'Home', path: '/' }]
          : [
              { name: 'Home', path: '/' },
              { name: meta.h1.split('—')[0].trim(), path: staticHit.path },
            ],
    };
  }

  const mZone = clean.match(/^\/transfers\/zone\/([^/]+)$/);
  if (mZone) {
    const hit = SEO_ZONES.find((z) => z.slug === mZone[1]);
    if (hit) {
      return {
        tab: 'explore',
        query: hit.name,
        title: clampMetaTitle(`${hit.code} (${hit.name}) Mutual Transfer | IRMutual`),
        h1: `${hit.name} (${hit.code}) Mutual Transfer Partners & Chains`,
        description: `Find active ${hit.name} (${hit.code}) mutual transfer partners, nearby divisions, 3-way chain routes & Annexure-A PDF proformas free on IRMutual.`,
        canonicalPath: clean,
        isKnown: true,
        kind: 'zone',
        entityLabel: hit.name,
        zoneCode: hit.code,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Directory', path: '/directory' },
          { name: `${hit.name} (${hit.code})`, path: clean },
        ],
      };
    }
  }

  const mDiv = clean.match(/^\/transfers\/division\/([^/]+)$/);
  if (mDiv) {
    const hit = SEO_DIVISIONS.find((d) => d.slug === mDiv[1]);
    if (hit) {
      return {
        tab: 'explore',
        query: hit.name,
        title: clampMetaTitle(`${hit.name} Division (${hit.zoneCode}) Mutual Transfer | IRMutual`),
        h1: `${hit.name} Division (${hit.zoneCode}) Mutual Transfer Partners`,
        description: `Search active ${hit.name} Division (${hit.zoneCode}) mutual transfer requests, nearby divisions & 3-way transfer chains under IREM Para 226.`,
        canonicalPath: clean,
        isKnown: true,
        kind: 'division',
        entityLabel: hit.name,
        zoneCode: hit.zoneCode,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Directory', path: '/directory' },
          { name: `${hit.name} Division`, path: clean },
        ],
      };
    }
  }

  const mPost = clean.match(/^\/transfers\/post\/([^/]+)$/);
  if (mPost) {
    const hit = SEO_POSTS.find((p) => p.slug === mPost[1]);
    if (hit) {
      const shortName = hit.name.split('(')[0].trim();
      return {
        tab: 'explore',
        query: hit.query,
        title: clampMetaTitle(`${shortName} Mutual Transfer (GP ₹${hit.gp}) | IRMutual`),
        h1: `${hit.name} Mutual Transfer — Grade Pay ₹${hit.gp}`,
        description: `Connect with ${hit.name} mutual transfer partners (Grade Pay ₹${hit.gp}) across all 18 Indian Railways zones with 2-way & 3-way chains.`,
        canonicalPath: clean,
        isKnown: true,
        kind: 'post',
        entityLabel: hit.name,
        gp: hit.gp,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Directory', path: '/directory' },
          { name: shortName, path: clean },
        ],
      };
    }
  }

  const mRoute = clean.match(/^\/transfers\/route\/([^/]+)$/);
  if (mRoute) {
    const hit = SEO_CORRIDORS.find((c) => c.slug === mRoute[1]);
    if (hit) {
      return {
        tab: 'explore',
        query: `${hit.from} to ${hit.to}`,
        title: clampMetaTitle(`${hit.from} to ${hit.to} Mutual Transfer | IRMutual`),
        h1: `${hit.from} to ${hit.to} Mutual Transfer — Direct & 3-Way Chains`,
        description: `Find direct 1-to-1 mutual swaps and closed-loop 3-way chain routes between ${hit.from} and ${hit.to} across Indian Railways on IRMutual.`,
        canonicalPath: clean,
        isKnown: true,
        kind: 'route',
        from: hit.from,
        to: hit.to,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Matches', path: '/matches' },
          { name: `${hit.from} to ${hit.to}`, path: clean },
        ],
      };
    }
  }

  const mListing = clean.match(/^\/listing\/([a-f0-9]{24})$/i);
  if (mListing) {
    return {
      tab: 'listing',
      title: 'Mutual Transfer Listing | IRMutual',
      h1: 'Indian Railways Mutual Transfer Listing',
      description: 'View this mutual transfer request, explore direct & 3-way chain matches, and draft your Joint Annexure-A PDF proforma free on IRMutual.',
      canonicalPath: clean,
      isKnown: true,
      kind: 'static',
      entityLabel: mListing[1],
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Directory', path: '/directory' },
        { name: 'Listing', path: clean },
      ],
    };
  }

  return {
    tab: 'explore',
    title: 'Page Not Found (404) | IRMutual',
    h1: 'Page Not Found',
    description: 'The requested page could not be found on IRMutual. Search 3,400+ Indian Railways mutual transfer listings across all 18 zones.',
    canonicalPath: clean,
    isKnown: false,
    noindex: true,
    kind: 'unknown',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: '404', path: clean },
    ],
  };
}
