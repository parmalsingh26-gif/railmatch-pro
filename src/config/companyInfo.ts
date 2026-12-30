export interface FounderProfile {
  id: string;
  name: string;
  role: string;
  location: string;
  shortBio: string;
  responsibilities: string[];
  email: string;
  linkedinUrl: string;
  photo: string;
  initials: string;
}

export interface PricingTier {
  id: string;
  name: string;
  badge: string;
  priceLabel: string;
  periodLabel: string;
  status: 'live' | 'planned';
  description: string;
  features: string[];
  ctaLabel: string;
  ctaAction: 'register' | 'contact';
}

export const COMPANY_INFO = {
  name: 'IRMutual',
  tagline: 'Cloud Workforce & Transfer Automation SaaS for Indian Railways Personnel',
  domain: 'https://irmutual.in',
  hostname: 'irmutual.in',
  supportEmail: 'support@irmutual.in',
  hqLocation: 'Jaipur, Rajasthan, India',
  hqCity: 'Jaipur',
  hqRegion: 'Rajasthan',
  hqCountry: 'IN',
  foundedYear: 2026,
  productStage: 'Live Production SaaS Web Application',
  lastUpdatedLegal: 'December 30, 2026',
  supportHours: 'Monday – Saturday, 10:00 AM – 7:00 PM IST',
  responseTime: 'Within 24–48 business hours',
  oneLineDescription:
    'Cloud-based SaaS web platform for Indian Railways employees combining 2-way and 3-way mutual transfer matching, deterministic 7th CPC TA & Contingency bill automation, and bilingual official correspondence workflows.',
  businessModelStatement:
    'IRMutual is a digital-first Software-as-a-Service (SaaS) product delivered over the web — not a consulting firm, agency, transfer brokerage, or custom development shop.',
  billingStatusNotice:
    'All live features are currently free (₹0) during Early Access with no payment gateway or paid checkout active today. Optional Pro subscriptions and usage-based API / Office Workspace plans are planned for future commercial rollout.',
} as const;

export const FOUNDING_TEAM: FounderProfile[] = [
  {
    id: 'parmal-singh-gurjar',
    name: 'Parmal Singh Gurjar',
    role: 'Founder & CEO',
    location: 'Jaipur, India',
    shortBio:
      'Leads product strategy, railway workflow automation, and overall execution across the IRMutual SaaS suite.',
    responsibilities: [
      'Product strategy & roadmap',
      'Railway rule & workflow design',
      'User research & partnerships',
    ],
    email: COMPANY_INFO.supportEmail,
    linkedinUrl: '',
    photo: '/team/parmal-singh-gurjar.jpg',
    initials: 'PG',
  },
  {
    id: 'pankaj-meena',
    name: 'Pankaj Meena',
    role: 'Co-Founder · Business & Growth',
    location: 'Jaipur, India',
    shortBio:
      'Drives user adoption, zone-level community outreach, commercial model design, and customer support operations.',
    responsibilities: [
      'Growth & distribution strategy',
      'Commercial & SaaS operations',
      'Employee onboarding & support',
    ],
    email: COMPANY_INFO.supportEmail,
    linkedinUrl: '',
    photo: '/team/pankaj-meena.jpg',
    initials: 'PM',
  },
  {
    id: 'sachin-kumar-sain',
    name: 'Sachin Kumar Sain',
    role: 'Co-Founder · Core Systems',
    location: 'Jaipur, India',
    shortBio:
      'Architects matching algorithms, deterministic calculation engines, document generation pipelines, and cloud reliability.',
    responsibilities: [
      'Matching & calculation engines',
      'Cloud infrastructure & security',
      'Document export & API reliability',
    ],
    email: COMPANY_INFO.supportEmail,
    linkedinUrl: '',
    photo: '/team/sachin-kumar-sain.jpg',
    initials: 'SS',
  },
];

export const PRICING_TIERS: PricingTier[] = [
  {
    id: 'free-early-access',
    name: 'Free / Early Access',
    badge: 'Live Now · Active',
    priceLabel: '₹0',
    periodLabel: 'Free during Early Access',
    status: 'live',
    description:
      'Full access to all currently live mutual transfer matching, deterministic TA & Contingency billing, and official letter drafting features under standard fair-usage limits.',
    features: [
      'Search across all 18 zones & 70+ divisions',
      '2-way, 3-way & 4-way mutual transfer chain discovery',
      '7 official Annexure-A & undertaking A4 PDF proformas',
      'Deterministic 7th CPC TA & Contingency G.A. 31 / WR calculator & Excel/PDF export',
      'Official Letter, Memo & Rajbhasha Drafting Studio (standard fair usage)',
      'Guest-masked privacy, profile controls & WebRTC peer-to-peer chat',
    ],
    ctaLabel: 'Use Free Now',
    ctaAction: 'register',
  },
  {
    id: 'pro-plus',
    name: 'Pro Individual',
    badge: 'Planned · Future Release',
    priceLabel: 'Planned',
    periodLabel: 'Future Subscription',
    status: 'planned',
    description:
      'No paid billing is active yet. This planned future tier will serve power users who process frequent TA claims, scanned office letters, and want priority route alerts.',
    features: [
      'Everything included in Free / Early Access',
      'High-volume AI TA & Contingency parsing and batch review',
      'Higher daily document OCR scan-to-reply limits',
      'Priority instant match alerts across target divisions & cadres',
      'Extended cloud archive for saved TA bills & office letters',
      'Priority email support (support@irmutual.in)',
    ],
    ctaLabel: 'Inquire for Early Access',
    ctaAction: 'contact',
  },
  {
    id: 'office-workspace',
    name: 'API & Office Workspace',
    badge: 'Planned · Usage-Based',
    priceLabel: 'Planned',
    periodLabel: 'Team & API Tiers',
    status: 'planned',
    description:
      'Planned commercial tier for establishment sections, depots, and multi-clerk offices requiring standardized bilingual templates, metered APIs, and compliance review workflows.',
    features: [
      'Multi-clerk shared official correspondence workspaces',
      'Standardized Rajbhasha Hindi/English template libraries',
      'TA & Contingency verification audit logs & bulk compliance checks',
      'Usage-based cloud OCR & automated document export capacity',
      'Dedicated onboarding, billing invoices & cloud SLA',
    ],
    ctaLabel: 'Contact Team',
    ctaAction: 'contact',
  },
];
