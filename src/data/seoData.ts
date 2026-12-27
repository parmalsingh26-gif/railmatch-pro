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
];

export const SEO_FAQS: Array<{ question: string; answer: string }> = [
  {
    question: 'How to apply for Indian Railways Mutual Transfer online on HRMS?',
    answer: 'First find a compatible mutual transfer partner (same department, grade pay/pay level, and roster category). On the Indian Railways HRMS portal, submit your Inter-Railway or Inter-Division Mutual Transfer application under IREM Vol-I Para 226 with the partner HRMS ID, joint Annexure-A proforma, bottom seniority declaration, and obtain forwarding/NOC from your Controlling Officer and Sr. DPO.',
  },
  {
    question: 'What is a 3-Way Mutual Transfer Chain in Indian Railways?',
    answer: 'When no direct 1-to-1 swap is available (for example, Bhavnagar to Jaipur), a 3-way chain connects three employees in a closed loop: Employee A (Bhavnagar → Jaipur), Employee B (Jaipur → Kota), and Employee C (Kota → Bhavnagar). RailMatch Pro automatically discovers 2-way, 3-way, and 4-way chain matches and lets you print the joint 3-way proforma as PDF.',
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
    answer: 'Open the Forms & Proformas section on RailMatch Pro to generate and export 7 ready-to-print A4 PDF documents in English or Hindi, including Joint Annexure-A Proforma, IREM Para 226 Undertaking, Reversion Consent Letter, 3-Way Chain Declaration, NOC/Vigilance Request, Quarter Surrender Declaration, and Spouse/PwBD Priority Letter.',
  },
  {
    question: 'Is RailMatch Pro free for railway employees?',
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
];
