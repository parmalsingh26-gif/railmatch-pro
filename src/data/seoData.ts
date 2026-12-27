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
  { path: '/about', priority: '0.7', changefreq: 'monthly', tab: 'about' },
  { path: '/privacy-policy', priority: '0.5', changefreq: 'monthly', tab: 'privacy' },
  { path: '/terms', priority: '0.5', changefreq: 'monthly', tab: 'terms' },
  { path: '/disclaimer', priority: '0.5', changefreq: 'monthly', tab: 'disclaimer' },
  { path: '/contact', priority: '0.7', changefreq: 'monthly', tab: 'contact' },
];

export const STATIC_SEO_META: Record<string, { title: string; description: string }> = {
  explore: {
    title: 'IRMutual (irmutual.in) — Indian Railways Mutual Transfer Portal (All 18 Zones & 3-Way Chains)',
    description: 'Find verified Indian Railways mutual transfer partners across all 18 zones & 70+ divisions. Free 2-way & 3-way chain matching, Live Voice Sahayak, IREM Para 226 eligibility check & Annexure-A PDF proformas.',
  },
  search: {
    title: 'Transfer Directory — Search Indian Railways Mutual Transfer Listings | IRMutual',
    description: 'Browse 3,400+ active mutual transfer requests across NWR, WR, WCR, NR, CR, ECR, ER, SR, SCR & all Indian Railways zones.',
  },
  matchmaker: {
    title: '2-Way, 3-Way & 4-Way Mutual Transfer Matches | IRMutual',
    description: 'Automatically discover direct 1-to-1 mutual swaps and closed-loop 3-way / 4-way railway mutual transfer chains.',
  },
  heatmap: {
    title: 'Live Zone Demand Analytics — All 18 Indian Railways Zones | IRMutual',
    description: 'Explore live supply vs demand across all 18 Indian Railways zones, top divisions, and busiest mutual transfer corridors.',
  },
  forms: {
    title: 'Mutual Transfer Annexure-A Proforma PDF & Official Forms Studio | IRMutual',
    description: 'Generate and print 7 official Indian Railways mutual transfer A4 PDF proformas in English & Hindi including Joint Annexure-A & 3-Way Chain application.',
  },
  guide: {
    title: 'IREM Vol-I Para 226 Mutual Transfer Rules & RBE Circulars | IRMutual',
    description: 'Complete Indian Railways mutual transfer rules: bottom seniority, SC/ST roster, reversion consent, RBE 131/2017, 08/2019 & HRMS process.',
  },
  rules: {
    title: 'Mutual Transfer Eligibility Checker (IREM Para 226) | IRMutual',
    description: 'Check your mutual transfer eligibility instantly across department, grade pay, reservation roster, medical category & probation rules.',
  },
  about: {
    title: 'About IRMutual (irmutual.in) — Independent Indian Railways Mutual Transfer Portal',
    description: 'Learn how IRMutual helps Indian Railways employees find direct & 3-way mutual transfer partners across all 18 zones for free.',
  },
  privacy: {
    title: 'Privacy Policy — IRMutual (irmutual.in)',
    description: 'Read how IRMutual protects employee privacy, masks guest phone numbers, encrypts live chat, and follows DPDP Act 2023 guidelines.',
  },
  terms: {
    title: 'Terms of Use — IRMutual (irmutual.in)',
    description: 'Terms and conditions for using IRMutual independent mutual transfer directory and matching tools.',
  },
  disclaimer: {
    title: 'Disclaimer — Independent Employee Portal | IRMutual',
    description: 'IRMutual (irmutual.in) is an independent matching portal and is not affiliated with Indian Railways, Ministry of Railways, IRCTC, or HRMS.',
  },
  contact: {
    title: 'Contact, Support & Listing Removal Desk | IRMutual (irmutual.in)',
    description: 'Contact IRMutual support for outdated listing takedowns, account assistance, grievance redressal, or feedback.',
  },
};

export function resolveSeoMetadataForPath(pathname: string): {
  tab: string;
  query?: string;
  title: string;
  description: string;
  canonicalPath: string;
} {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  const staticHit = STATIC_SEO_PATHS.find((s) => s.path === clean);
  if (staticHit && STATIC_SEO_META[staticHit.tab]) {
    return {
      tab: staticHit.tab,
      title: STATIC_SEO_META[staticHit.tab].title,
      description: STATIC_SEO_META[staticHit.tab].description,
      canonicalPath: staticHit.path,
    };
  }

  const mZone = clean.match(/^\/transfers\/zone\/([^/]+)$/);
  if (mZone) {
    const hit = SEO_ZONES.find((z) => z.slug === mZone[1]);
    if (hit) {
      return {
        tab: 'explore',
        query: hit.name,
        title: `${hit.name} (${hit.code}) Mutual Transfer — Listings & 3-Way Chains | IRMutual`,
        description: `Find active ${hit.name} (${hit.code}) mutual transfer partners, nearby divisions, 3-way chains & downloadable Annexure-A PDF proformas on IRMutual.`,
        canonicalPath: clean,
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
        title: `${hit.name} Division (${hit.zoneCode}) Mutual Transfer Partners | IRMutual`,
        description: `Search verified ${hit.name} Division mutual transfer requests, nearby divisions & 3-way transfer chains under IREM Para 226 on IRMutual.`,
        canonicalPath: clean,
      };
    }
  }

  const mPost = clean.match(/^\/transfers\/post\/([^/]+)$/);
  if (mPost) {
    const hit = SEO_POSTS.find((p) => p.slug === mPost[1]);
    if (hit) {
      return {
        tab: 'explore',
        query: hit.query,
        title: `${hit.name} Mutual Transfer (GP ₹${hit.gp}) Across All 18 Zones | IRMutual`,
        description: `Connect with ${hit.name} mutual transfer partners (Grade Pay ₹${hit.gp}) across all 18 Indian Railways zones on IRMutual.`,
        canonicalPath: clean,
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
        title: `${hit.label} — Direct & 3-Way Chain Routes | IRMutual`,
        description: `Find direct mutual transfer swaps and 3-way closed chain routes for ${hit.from} to ${hit.to} across Indian Railways on IRMutual.`,
        canonicalPath: clean,
      };
    }
  }

  return {
    tab: 'explore',
    title: STATIC_SEO_META.explore.title,
    description: STATIC_SEO_META.explore.description,
    canonicalPath: '/',
  };
}
