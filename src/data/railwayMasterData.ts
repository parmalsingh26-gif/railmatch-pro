export interface RailwayZone {
  code: string;
  name: string;
  hq: string;
  divisions: string[];
}

export const RAILWAY_ZONES: RailwayZone[] = [
  { code: 'CR', name: 'Central Railway', hq: 'Mumbai CSMT', divisions: ['Mumbai', 'Bhusaval', 'Nagpur', 'Pune', 'Solapur'] },
  { code: 'ER', name: 'Eastern Railway', hq: 'Kolkata', divisions: ['Howrah', 'Sealdah', 'Asansol', 'Malda'] },
  { code: 'ECR', name: 'East Central Railway', hq: 'Hajipur', divisions: ['Danapur', 'Dhanbad', 'Pt. Deen Dayal Upadhyaya', 'Samastipur', 'Sonpur'] },
  { code: 'ECoR', name: 'East Coast Railway', hq: 'Bhubaneswar', divisions: ['Khurda Road', 'Sambalpur', 'Waltair'] },
  { code: 'NR', name: 'Northern Railway', hq: 'New Delhi', divisions: ['Delhi', 'Ambala', 'Firozpur', 'Lucknow', 'Moradabad'] },
  { code: 'NCR', name: 'North Central Railway', hq: 'Prayagraj', divisions: ['Prayagraj', 'Agra', 'Jhansi'] },
  { code: 'NER', name: 'North Eastern Railway', hq: 'Gorakhpur', divisions: ['Izzatnagar', 'Lucknow', 'Varanasi', 'Gorakhpur'] },
  { code: 'NFR', name: 'Northeast Frontier Railway', hq: 'Guwahati', divisions: ['Alipurduar', 'Katihar', 'Lumding', 'Rangiya', 'Tinsukia'] },
  { code: 'NWR', name: 'North Western Railway', hq: 'Jaipur', divisions: ['Jaipur', 'Ajmer', 'Bikaner', 'Jodhpur'] },
  { code: 'SR', name: 'Southern Railway', hq: 'Chennai', divisions: ['Chennai', 'Madurai', 'Palakkad', 'Salem', 'Thiruvananthapuram', 'Tiruchirappalli'] },
  { code: 'SCR', name: 'South Central Railway', hq: 'Secunderabad', divisions: ['Secunderabad', 'Hyderabad', 'Guntakal', 'Guntur', 'Nanded', 'Vijayawada'] },
  { code: 'SCoR', name: 'South Coast Railway', hq: 'Visakhapatnam', divisions: ['Visakhapatnam', 'Vijayawada', 'Guntur', 'Guntakal'] },
  { code: 'SER', name: 'South Eastern Railway', hq: 'Kolkata', divisions: ['Adra', 'Chakradharpur', 'Kharagpur', 'Ranchi'] },
  { code: 'SECR', name: 'South East Central Railway', hq: 'Bilaspur', divisions: ['Bilaspur', 'Nagpur', 'Raipur'] },
  { code: 'SWR', name: 'South Western Railway', hq: 'Hubballi', divisions: ['Hubballi', 'Bengaluru', 'Mysuru'] },
  { code: 'WR', name: 'Western Railway', hq: 'Mumbai Churchgate', divisions: ['Mumbai Central', 'Ahmedabad', 'Bhavnagar', 'Rajkot', 'Ratlam', 'Vadodara'] },
  { code: 'WCR', name: 'West Central Railway', hq: 'Jabalpur', divisions: ['Jabalpur', 'Bhopal', 'Kota'] },
  { code: 'MRK', name: 'Metro Railway Kolkata', hq: 'Kolkata', divisions: ['Kolkata Metro'] },
];

export const ZONE_NAMES = RAILWAY_ZONES.map((z) => z.name);

export const ZONE_BY_NAME = new Map<string, RailwayZone>(
  RAILWAY_ZONES.map((z) => [z.name, z])
);

export const RAILWAY_DEPARTMENTS = [
  'Operating (Traffic)',
  'Commercial',
  'Engineering (Civil)',
  'Mechanical',
  'Electrical',
  'Signal & Telecom (S&T)',
  'Personnel',
  'Accounts',
  'Stores',
  'Medical',
  'Security (RPF)',
  'Rajbhasha (Official Language)',
  'General Administration',
] as const;

export const DEPARTMENT_ALIASES: Record<string, string> = {
  operating: 'Operating (Traffic)',
  traffic: 'Operating (Traffic)',
  optg: 'Operating (Traffic)',
  running: 'Operating (Traffic)',
  परिचालन: 'Operating (Traffic)',
  commercial: 'Commercial',
  comm: 'Commercial',
  वाणिज्य: 'Commercial',
  engineering: 'Engineering (Civil)',
  engg: 'Engineering (Civil)',
  'p-way': 'Engineering (Civil)',
  pway: 'Engineering (Civil)',
  works: 'Engineering (Civil)',
  civil: 'Engineering (Civil)',
  इंजीनियरिंग: 'Engineering (Civil)',
  mechanical: 'Mechanical',
  mech: 'Mechanical',
  'c&w': 'Mechanical',
  diesel: 'Mechanical',
  यांत्रिक: 'Mechanical',
  electrical: 'Electrical',
  elec: 'Electrical',
  trd: 'Electrical',
  trs: 'Electrical',
  विद्युत: 'Electrical',
  signal: 'Signal & Telecom (S&T)',
  's&t': 'Signal & Telecom (S&T)',
  telecom: 'Signal & Telecom (S&T)',
  सिग्नल: 'Signal & Telecom (S&T)',
  personnel: 'Personnel',
  pers: 'Personnel',
  कार्मिक: 'Personnel',
  accounts: 'Accounts',
  accts: 'Accounts',
  finance: 'Accounts',
  लेखा: 'Accounts',
  stores: 'Stores',
  भंडार: 'Stores',
  medical: 'Medical',
  चिकित्सा: 'Medical',
  rpf: 'Security (RPF)',
  security: 'Security (RPF)',
  सुरक्षा: 'Security (RPF)',
  rajbhasha: 'Rajbhasha (Official Language)',
  'raj bhasha': 'Rajbhasha (Official Language)',
  'official language': 'Rajbhasha (Official Language)',
  hindi: 'Rajbhasha (Official Language)',
  राजभाषा: 'Rajbhasha (Official Language)',
  ministerial: 'General Administration',
  general: 'General Administration',
};

export function normalizeDepartment(dept: string): string {
  const trimmed = (dept || '').trim();
  const exact = RAILWAY_DEPARTMENTS.find((d) => d.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;
  const lower = trimmed.toLowerCase();
  for (const [alias, canonical] of Object.entries(DEPARTMENT_ALIASES)) {
    if (lower.includes(alias)) return canonical;
  }
  return trimmed;
}

export interface PayLevelOption {
  gradePay: string;
  level: string;
  label: string;
}

export const PAY_LEVELS: PayLevelOption[] = [
  { gradePay: '1800', level: 'Level 1', label: 'Level 1 (GP ₹1800)' },
  { gradePay: '1900', level: 'Level 2', label: 'Level 2 (GP ₹1900)' },
  { gradePay: '2000', level: 'Level 3', label: 'Level 3 (GP ₹2000)' },
  { gradePay: '2400', level: 'Level 4', label: 'Level 4 (GP ₹2400)' },
  { gradePay: '2800', level: 'Level 5', label: 'Level 5 (GP ₹2800)' },
  { gradePay: '4200', level: 'Level 6', label: 'Level 6 (GP ₹4200)' },
  { gradePay: '4600', level: 'Level 7', label: 'Level 7 (GP ₹4600)' },
  { gradePay: '4800', level: 'Level 8', label: 'Level 8 (GP ₹4800)' },
  { gradePay: '5400', level: 'Level 9', label: 'Level 9 (GP ₹5400)' },
  { gradePay: '5400-10', level: 'Level 10', label: 'Level 10 (GP ₹5400 Group B)' },
];

export const MEDICAL_CATEGORIES = ['A1', 'A2', 'A3', 'B1', 'B2', 'C1', 'C2'] as const;
export type MedicalCategory = typeof MEDICAL_CATEGORIES[number];

export const RECRUITMENT_TYPES = [
  'Direct Recruitment (RRB/RRC)',
  'Promotee',
  'Compassionate Ground (CG)',
  'Sports Quota',
  'Cultural Quota',
] as const;
export type RecruitmentType = typeof RECRUITMENT_TYPES[number];

export const SOCIAL_CATEGORIES = ['UR', 'OBC', 'SC', 'ST', 'EWS'] as const;
export type SocialCategory = typeof SOCIAL_CATEGORIES[number];

export const QUALIFICATION_OPTIONS = [
  '10th',
  '12th',
  'ITI',
  'Act Apprentice',
  'Diploma',
  'Graduate',
  'B.Tech',
  'Post Graduate',
] as const;

export const COMMON_POSTS_BY_DEPT: Record<string, string[]> = {
  'Operating (Traffic)': ['Station Master', 'Train Manager (Goods Guard)', 'Pointsman', 'Traffic Assistant', 'Section Controller', 'Shunting Master'],
  Commercial: ['TC / Ticket Clerk', 'TTE', 'Senior Commercial cum Ticket Clerk', 'Commercial Apprentice', 'Goods Clerk', 'ECRC'],
  'Engineering (Civil)': ['Track Maintainer (Trackman)', 'Junior Engineer (P-Way)', 'Junior Engineer (Works)', 'Technician (Works)', 'Senior Section Engineer'],
  Mechanical: ['ALP (Assistant Loco Pilot)', 'Loco Pilot', 'Technician III (C&W)', 'Technician II', 'Technician I', 'Junior Engineer (Mech)'],
  Electrical: ['Technician III (TRD/TRS)', 'Junior Engineer (Electrical)', 'Senior Section Engineer (Elec)', 'Helper / Khalasi', 'Electrician'],
  'Signal & Telecom (S&T)': ['Signal Maintainer (ESM)', 'Telecom Maintainer (TCM)', 'Junior Engineer (S&T)', 'Helper (S&T)'],
  Personnel: ['Junior Clerk', 'Senior Clerk', 'Office Superintendent', 'Welfare Inspector'],
  Accounts: ['Junior Accounts Assistant (JAA)', 'Accounts Assistant', 'Accounts Clerk', 'SSO'],
  Stores: ['Junior Clerk (Stores)', 'Depot Material Superintendent (DMS)', 'Khalasi'],
  Medical: ['Nursing Officer', 'Pharmacist', 'Lab Assistant', 'Hospital Attendant'],
  'Security (RPF)': ['Constable (RPF)', 'Head Constable', 'Sub-Inspector (RPF)'],
  'General Administration': ['Junior Clerk', 'Senior Clerk', 'Office Superintendent', 'Stenographer'],
};

export function getDivisionsForZone(zoneName: string): string[] {
  return ZONE_BY_NAME.get(zoneName)?.divisions ?? [];
}

export function getPayLevelLabel(gradePay: string): string {
  const found = PAY_LEVELS.find((p) => p.gradePay === gradePay);
  return found ? found.label : `GP ₹${gradePay}`;
}

export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ============================================================================
// Comprehensive Alias & Lookup Tables for WhatsApp / Telegram / Facebook Parser
// & Multi-Zone Matchmaking
// ============================================================================

export const ZONE_ALIASES: Record<string, string> = {
  // Codes (canonical + dotted/lowercase)
  cr: 'Central Railway',
  'c.r.': 'Central Railway',
  'central railway': 'Central Railway',
  central: 'Central Railway',
  er: 'Eastern Railway',
  'e.r.': 'Eastern Railway',
  'eastern railway': 'Eastern Railway',
  eastern: 'Eastern Railway',
  ecr: 'East Central Railway',
  'e.c.r.': 'East Central Railway',
  'east central railway': 'East Central Railway',
  'east central': 'East Central Railway',
  ecor: 'East Coast Railway',
  'e.co.r.': 'East Coast Railway',
  'east coast railway': 'East Coast Railway',
  'east coast': 'East Coast Railway',
  nr: 'Northern Railway',
  'n.r.': 'Northern Railway',
  'northern railway': 'Northern Railway',
  northern: 'Northern Railway',
  ncr: 'North Central Railway',
  'n.c.r.': 'North Central Railway',
  'north central railway': 'North Central Railway',
  'north central': 'North Central Railway',
  ner: 'North Eastern Railway',
  'n.e.r.': 'North Eastern Railway',
  'north eastern railway': 'North Eastern Railway',
  'north eastern': 'North Eastern Railway',
  nfr: 'Northeast Frontier Railway',
  'n.f.r.': 'Northeast Frontier Railway',
  'northeast frontier railway': 'Northeast Frontier Railway',
  'north east frontier': 'Northeast Frontier Railway',
  'nf railway': 'Northeast Frontier Railway',
  nwr: 'North Western Railway',
  'n.w.r.': 'North Western Railway',
  'north western railway': 'North Western Railway',
  'north western': 'North Western Railway',
  sr: 'Southern Railway',
  's.r.': 'Southern Railway',
  'southern railway': 'Southern Railway',
  southern: 'Southern Railway',
  scr: 'South Central Railway',
  's.c.r.': 'South Central Railway',
  'south central railway': 'South Central Railway',
  'south central': 'South Central Railway',
  scor: 'South Coast Railway',
  's.co.r.': 'South Coast Railway',
  'south coast railway': 'South Coast Railway',
  'south coast': 'South Coast Railway',
  ser: 'South Eastern Railway',
  's.e.r.': 'South Eastern Railway',
  'south eastern railway': 'South Eastern Railway',
  'south eastern': 'South Eastern Railway',
  secr: 'South East Central Railway',
  's.e.c.r.': 'South East Central Railway',
  'south east central railway': 'South East Central Railway',
  'south east central': 'South East Central Railway',
  swr: 'South Western Railway',
  's.w.r.': 'South Western Railway',
  'south western railway': 'South Western Railway',
  'south western': 'South Western Railway',
  wr: 'Western Railway',
  'w.r.': 'Western Railway',
  'western railway': 'Western Railway',
  western: 'Western Railway',
  wcr: 'West Central Railway',
  'w.c.r.': 'West Central Railway',
  'west central railway': 'West Central Railway',
  'west central': 'West Central Railway',
  mrk: 'Metro Railway Kolkata',
  metro: 'Metro Railway Kolkata',
  'kolkata metro': 'Metro Railway Kolkata',
  'metro railway kolkata': 'Metro Railway Kolkata',
};

export function resolveZoneName(input: string): string | null {
  if (!input) return null;
  const cleaned = input.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  if (ZONE_ALIASES[cleaned]) return ZONE_ALIASES[cleaned];
  const noDots = cleaned.replace(/\./g, '').trim();
  if (ZONE_ALIASES[noDots]) return ZONE_ALIASES[noDots];
  const exact = RAILWAY_ZONES.find(
    (z) => z.name.toLowerCase() === cleaned || z.code.toLowerCase() === noDots
  );
  return exact ? exact.name : null;
}

export interface ZoneDivisionMatch {
  zone: string;
  division: string;
}

const DIVISION_ALIAS_MAP: Record<string, ZoneDivisionMatch> = {
  // Common legacy/alternate names & codes
  allahabad: { zone: 'North Central Railway', division: 'Prayagraj' },
  ald: { zone: 'North Central Railway', division: 'Prayagraj' },
  pryj: { zone: 'North Central Railway', division: 'Prayagraj' },
  mughalsarai: { zone: 'East Central Railway', division: 'Pt. Deen Dayal Upadhyaya' },
  mgs: { zone: 'East Central Railway', division: 'Pt. Deen Dayal Upadhyaya' },
  ddu: { zone: 'East Central Railway', division: 'Pt. Deen Dayal Upadhyaya' },
  'pt ddu': { zone: 'East Central Railway', division: 'Pt. Deen Dayal Upadhyaya' },
  trivandrum: { zone: 'Southern Railway', division: 'Thiruvananthapuram' },
  tvc: { zone: 'Southern Railway', division: 'Thiruvananthapuram' },
  trichy: { zone: 'Southern Railway', division: 'Tiruchirappalli' },
  tpj: { zone: 'Southern Railway', division: 'Tiruchirappalli' },
  hubli: { zone: 'South Western Railway', division: 'Hubballi' },
  ubl: { zone: 'South Western Railway', division: 'Hubballi' },
  bangalore: { zone: 'South Western Railway', division: 'Bengaluru' },
  bengaluru: { zone: 'South Western Railway', division: 'Bengaluru' },
  sbc: { zone: 'South Western Railway', division: 'Bengaluru' },
  mysore: { zone: 'South Western Railway', division: 'Mysuru' },
  mys: { zone: 'South Western Railway', division: 'Mysuru' },
  bombay: { zone: 'Western Railway', division: 'Mumbai Central' },
  bct: { zone: 'Western Railway', division: 'Mumbai Central' },
  mmct: { zone: 'Western Railway', division: 'Mumbai Central' },
  'mumbai central': { zone: 'Western Railway', division: 'Mumbai Central' },
  csmt: { zone: 'Central Railway', division: 'Mumbai' },
  bb: { zone: 'Central Railway', division: 'Mumbai' },
  ferozepur: { zone: 'Northern Railway', division: 'Firozpur' },
  fzr: { zone: 'Northern Railway', division: 'Firozpur' },
  bikaner: { zone: 'North Western Railway', division: 'Bikaner' },
  bkn: { zone: 'North Western Railway', division: 'Bikaner' },
  jodhpur: { zone: 'North Western Railway', division: 'Jodhpur' },
  ju: { zone: 'North Western Railway', division: 'Jodhpur' },
  ajmer: { zone: 'North Western Railway', division: 'Ajmer' },
  aii: { zone: 'North Western Railway', division: 'Ajmer' },
  jaipur: { zone: 'North Western Railway', division: 'Jaipur' },
  jp: { zone: 'North Western Railway', division: 'Jaipur' },
  kota: { zone: 'West Central Railway', division: 'Kota' },
  bhopal: { zone: 'West Central Railway', division: 'Bhopal' },
  bpl: { zone: 'West Central Railway', division: 'Bhopal' },
  jabalpur: { zone: 'West Central Railway', division: 'Jabalpur' },
  jbp: { zone: 'West Central Railway', division: 'Jabalpur' },
  ratlam: { zone: 'Western Railway', division: 'Ratlam' },
  rtm: { zone: 'Western Railway', division: 'Ratlam' },
  ahmedabad: { zone: 'Western Railway', division: 'Ahmedabad' },
  adi: { zone: 'Western Railway', division: 'Ahmedabad' },
  vadodara: { zone: 'Western Railway', division: 'Vadodara' },
  baroda: { zone: 'Western Railway', division: 'Vadodara' },
  brc: { zone: 'Western Railway', division: 'Vadodara' },
  rajkot: { zone: 'Western Railway', division: 'Rajkot' },
  rjt: { zone: 'Western Railway', division: 'Rajkot' },
  bhavnagar: { zone: 'Western Railway', division: 'Bhavnagar' },
  bvp: { zone: 'Western Railway', division: 'Bhavnagar' },
  bhusaval: { zone: 'Central Railway', division: 'Bhusaval' },
  bsl: { zone: 'Central Railway', division: 'Bhusaval' },
  solapur: { zone: 'Central Railway', division: 'Solapur' },
  sur: { zone: 'Central Railway', division: 'Solapur' },
  waltair: { zone: 'East Coast Railway', division: 'Waltair' },
  wat: { zone: 'East Coast Railway', division: 'Waltair' },
  khurda: { zone: 'East Coast Railway', division: 'Khurda Road' },
  kur: { zone: 'East Coast Railway', division: 'Khurda Road' },
  sambalpur: { zone: 'East Coast Railway', division: 'Sambalpur' },
  sbp: { zone: 'East Coast Railway', division: 'Sambalpur' },
  jhansi: { zone: 'North Central Railway', division: 'Jhansi' },
  jhs: { zone: 'North Central Railway', division: 'Jhansi' },
  vglj: { zone: 'North Central Railway', division: 'Jhansi' },
  agra: { zone: 'North Central Railway', division: 'Agra' },
  agc: { zone: 'North Central Railway', division: 'Agra' },
  ambala: { zone: 'Northern Railway', division: 'Ambala' },
  umb: { zone: 'Northern Railway', division: 'Ambala' },
  moradabad: { zone: 'Northern Railway', division: 'Moradabad' },
  mb: { zone: 'Northern Railway', division: 'Moradabad' },
  delhi: { zone: 'Northern Railway', division: 'Delhi' },
  dli: { zone: 'Northern Railway', division: 'Delhi' },
  izzatnagar: { zone: 'North Eastern Railway', division: 'Izzatnagar' },
  izn: { zone: 'North Eastern Railway', division: 'Izzatnagar' },
  varanasi: { zone: 'North Eastern Railway', division: 'Varanasi' },
  bsb: { zone: 'North Eastern Railway', division: 'Varanasi' },
  danapur: { zone: 'East Central Railway', division: 'Danapur' },
  dnr: { zone: 'East Central Railway', division: 'Danapur' },
  dhanbad: { zone: 'East Central Railway', division: 'Dhanbad' },
  dhn: { zone: 'East Central Railway', division: 'Dhanbad' },
  samastipur: { zone: 'East Central Railway', division: 'Samastipur' },
  spj: { zone: 'East Central Railway', division: 'Samastipur' },
  sonpur: { zone: 'East Central Railway', division: 'Sonpur' },
  see: { zone: 'East Central Railway', division: 'Sonpur' },
  howrah: { zone: 'Eastern Railway', division: 'Howrah' },
  hwh: { zone: 'Eastern Railway', division: 'Howrah' },
  sealdah: { zone: 'Eastern Railway', division: 'Sealdah' },
  sdah: { zone: 'Eastern Railway', division: 'Sealdah' },
  asansol: { zone: 'Eastern Railway', division: 'Asansol' },
  asn: { zone: 'Eastern Railway', division: 'Asansol' },
  malda: { zone: 'Eastern Railway', division: 'Malda' },
  mldt: { zone: 'Eastern Railway', division: 'Malda' },
  alipurduar: { zone: 'Northeast Frontier Railway', division: 'Alipurduar' },
  apdj: { zone: 'Northeast Frontier Railway', division: 'Alipurduar' },
  katihar: { zone: 'Northeast Frontier Railway', division: 'Katihar' },
  kir: { zone: 'Northeast Frontier Railway', division: 'Katihar' },
  lumding: { zone: 'Northeast Frontier Railway', division: 'Lumding' },
  lmg: { zone: 'Northeast Frontier Railway', division: 'Lumding' },
  rangiya: { zone: 'Northeast Frontier Railway', division: 'Rangiya' },
  rny: { zone: 'Northeast Frontier Railway', division: 'Rangiya' },
  tinsukia: { zone: 'Northeast Frontier Railway', division: 'Tinsukia' },
  tsk: { zone: 'Northeast Frontier Railway', division: 'Tinsukia' },
  secunderabad: { zone: 'South Central Railway', division: 'Secunderabad' },
  hyderabad: { zone: 'South Central Railway', division: 'Hyderabad' },
  hyb: { zone: 'South Central Railway', division: 'Hyderabad' },
  guntakal: { zone: 'South Central Railway', division: 'Guntakal' },
  gtl: { zone: 'South Central Railway', division: 'Guntakal' },
  guntur: { zone: 'South Central Railway', division: 'Guntur' },
  gnt: { zone: 'South Central Railway', division: 'Guntur' },
  nanded: { zone: 'South Central Railway', division: 'Nanded' },
  ned: { zone: 'South Central Railway', division: 'Nanded' },
  vijayawada: { zone: 'South Central Railway', division: 'Vijayawada' },
  bza: { zone: 'South Central Railway', division: 'Vijayawada' },
  visakhapatnam: { zone: 'South Coast Railway', division: 'Visakhapatnam' },
  vizag: { zone: 'South Coast Railway', division: 'Visakhapatnam' },
  vskp: { zone: 'South Coast Railway', division: 'Visakhapatnam' },
  kharagpur: { zone: 'South Eastern Railway', division: 'Kharagpur' },
  kgp: { zone: 'South Eastern Railway', division: 'Kharagpur' },
  chakradharpur: { zone: 'South Eastern Railway', division: 'Chakradharpur' },
  ckp: { zone: 'South Eastern Railway', division: 'Chakradharpur' },
  ranchi: { zone: 'South Eastern Railway', division: 'Ranchi' },
  rnc: { zone: 'South Eastern Railway', division: 'Ranchi' },
  adra: { zone: 'South Eastern Railway', division: 'Adra' },
  bilaspur: { zone: 'South East Central Railway', division: 'Bilaspur' },
  bsp: { zone: 'South East Central Railway', division: 'Bilaspur' },
  raipur: { zone: 'South East Central Railway', division: 'Raipur' },
  madurai: { zone: 'Southern Railway', division: 'Madurai' },
  mdu: { zone: 'Southern Railway', division: 'Madurai' },
  palakkad: { zone: 'Southern Railway', division: 'Palakkad' },
  pgt: { zone: 'Southern Railway', division: 'Palakkad' },
  salem: { zone: 'Southern Railway', division: 'Salem' },
  chennai: { zone: 'Southern Railway', division: 'Chennai' },
  mas: { zone: 'Southern Railway', division: 'Chennai' },
  pune: { zone: 'Central Railway', division: 'Pune' },
  nagpur: { zone: 'Central Railway', division: 'Nagpur' },
  ngp: { zone: 'Central Railway', division: 'Nagpur' },
  lucknow: { zone: 'Northern Railway', division: 'Lucknow' },
  lko: { zone: 'Northern Railway', division: 'Lucknow' },
  // Major railway cities, alternate spellings & common typos
  patna: { zone: 'East Central Railway', division: 'Danapur' },
  kanpur: { zone: 'North Central Railway', division: 'Prayagraj' },
  indore: { zone: 'Western Railway', division: 'Ratlam' },
  indaur: { zone: 'Western Railway', division: 'Ratlam' },
  ujjain: { zone: 'Western Railway', division: 'Ratlam' },
  ujjan: { zone: 'Western Railway', division: 'Ratlam' },
  udaipur: { zone: 'North Western Railway', division: 'Ajmer' },
  'abu road': { zone: 'North Western Railway', division: 'Ajmer' },
  surat: { zone: 'Western Railway', division: 'Mumbai Central' },
  valsad: { zone: 'Western Railway', division: 'Mumbai Central' },
  vapi: { zone: 'Western Railway', division: 'Mumbai Central' },
  gorakhpur: { zone: 'North Eastern Railway', division: 'Gorakhpur' },
  churchgate: { zone: 'Western Railway', division: 'Mumbai Central' },
  ccg: { zone: 'Western Railway', division: 'Mumbai Central' },
  'garden reach': { zone: 'South Eastern Railway', division: 'Kolkata HQ' },
  grc: { zone: 'South Eastern Railway', division: 'Kolkata HQ' },
  'kolkata hq': { zone: 'South Eastern Railway', division: 'Kolkata HQ' },
  guwahati: { zone: 'Northeast Frontier Railway', division: 'Lumding' },
  bhubaneswar: { zone: 'East Coast Railway', division: 'Khurda Road' },
  puri: { zone: 'East Coast Railway', division: 'Khurda Road' },
  cuttack: { zone: 'East Coast Railway', division: 'Khurda Road' },
  kolkata: { zone: 'Eastern Railway', division: 'Howrah' },
  calcutta: { zone: 'Eastern Railway', division: 'Howrah' },
  kolkatta: { zone: 'Eastern Railway', division: 'Howrah' },
  gwalior: { zone: 'North Central Railway', division: 'Jhansi' },
  mathura: { zone: 'North Central Railway', division: 'Agra' },
  itarsi: { zone: 'West Central Railway', division: 'Bhopal' },
  bina: { zone: 'West Central Railway', division: 'Bhopal' },
  chandigarh: { zone: 'Northern Railway', division: 'Ambala' },
  saharanpur: { zone: 'Northern Railway', division: 'Ambala' },
  ludhiana: { zone: 'Northern Railway', division: 'Firozpur' },
  amritsar: { zone: 'Northern Railway', division: 'Firozpur' },
  jammu: { zone: 'Northern Railway', division: 'Firozpur' },
  jalandhar: { zone: 'Northern Railway', division: 'Firozpur' },
  ghaziabad: { zone: 'Northern Railway', division: 'Delhi' },
  noida: { zone: 'Northern Railway', division: 'Delhi' },
  faridabad: { zone: 'Northern Railway', division: 'Delhi' },
  rohtak: { zone: 'Northern Railway', division: 'Delhi' },
  panipat: { zone: 'Northern Railway', division: 'Delhi' },
  rewari: { zone: 'Northern Railway', division: 'Delhi' },
  dilli: { zone: 'Northern Railway', division: 'Delhi' },
  dilhi: { zone: 'Northern Railway', division: 'Delhi' },
  'new delhi': { zone: 'Northern Railway', division: 'Delhi' },
  kalyan: { zone: 'Central Railway', division: 'Mumbai' },
  thane: { zone: 'Central Railway', division: 'Mumbai' },
  panvel: { zone: 'Central Railway', division: 'Mumbai' },
  dadar: { zone: 'Central Railway', division: 'Mumbai' },
  mumbay: { zone: 'Central Railway', division: 'Mumbai' },
  nashik: { zone: 'Central Railway', division: 'Bhusaval' },
  manmad: { zone: 'Central Railway', division: 'Bhusaval' },
  tatanagar: { zone: 'South Eastern Railway', division: 'Chakradharpur' },
  jamshedpur: { zone: 'South Eastern Railway', division: 'Chakradharpur' },
  rourkela: { zone: 'South Eastern Railway', division: 'Chakradharpur' },
  gaya: { zone: 'East Central Railway', division: 'Dhanbad' },
  bokaro: { zone: 'East Central Railway', division: 'Dhanbad' },
  coimbatore: { zone: 'Southern Railway', division: 'Salem' },
  erode: { zone: 'Southern Railway', division: 'Salem' },
  kochi: { zone: 'Southern Railway', division: 'Thiruvananthapuram' },
  ernakulam: { zone: 'Southern Railway', division: 'Thiruvananthapuram' },
  cochin: { zone: 'Southern Railway', division: 'Thiruvananthapuram' },
  'sawai madhopur': { zone: 'West Central Railway', division: 'Kota' },
  'gangapur city': { zone: 'West Central Railway', division: 'Kota' },
  bharatpur: { zone: 'West Central Railway', division: 'Kota' },
  alwar: { zone: 'North Western Railway', division: 'Jaipur' },
  sikar: { zone: 'North Western Railway', division: 'Jaipur' },
  bandikui: { zone: 'North Western Railway', division: 'Jaipur' },
  phulera: { zone: 'North Western Railway', division: 'Jaipur' },
  jaypur: { zone: 'North Western Railway', division: 'Jaipur' },
  jypur: { zone: 'North Western Railway', division: 'Jaipur' },
  bareilly: { zone: 'Northern Railway', division: 'Moradabad' },
  dehradun: { zone: 'Northern Railway', division: 'Moradabad' },
  haridwar: { zone: 'Northern Railway', division: 'Moradabad' },
  shahjahanpur: { zone: 'Northern Railway', division: 'Moradabad' },
  katni: { zone: 'West Central Railway', division: 'Jabalpur' },
  satna: { zone: 'West Central Railway', division: 'Jabalpur' },
  rewa: { zone: 'West Central Railway', division: 'Jabalpur' },
  banaras: { zone: 'North Eastern Railway', division: 'Varanasi' },
  benaras: { zone: 'North Eastern Railway', division: 'Varanasi' },
  varansi: { zone: 'North Eastern Railway', division: 'Varanasi' },
  kashi: { zone: 'North Eastern Railway', division: 'Varanasi' },
  lakhnow: { zone: 'Northern Railway', division: 'Lucknow' },
  luknow: { zone: 'Northern Railway', division: 'Lucknow' },
  ahmadabad: { zone: 'Western Railway', division: 'Ahmedabad' },
  ahemdabad: { zone: 'Western Railway', division: 'Ahmedabad' },
  hydrabad: { zone: 'South Central Railway', division: 'Hyderabad' },
  banglore: { zone: 'South Western Railway', division: 'Bengaluru' },
  madras: { zone: 'Southern Railway', division: 'Chennai' },
  poona: { zone: 'Central Railway', division: 'Pune' },
  secunderbad: { zone: 'South Central Railway', division: 'Secunderabad' },
  jabalpore: { zone: 'West Central Railway', division: 'Jabalpur' },
  bhupal: { zone: 'West Central Railway', division: 'Bhopal' },
};

// Build canonical reverse index for all divisions across all 18 zones
export const DIVISION_TO_ZONE: Record<string, ZoneDivisionMatch> = { ...DIVISION_ALIAS_MAP };
for (const zone of RAILWAY_ZONES) {
  for (const division of zone.divisions) {
    const key = division.toLowerCase();
    if (!DIVISION_TO_ZONE[key]) {
      DIVISION_TO_ZONE[key] = { zone: zone.name, division };
    }
  }
}

export function findZoneByDivision(input: string): ZoneDivisionMatch | null {
  if (!input) return null;
  const cleaned = input.trim().toLowerCase().replace(/\s+div(?:ision)?$/i, '').trim();
  if (!cleaned) return null;
  if (DIVISION_TO_ZONE[cleaned]) return DIVISION_TO_ZONE[cleaned];
  const st = MAJOR_STATION_MAP[cleaned.toUpperCase()];
  if (st) return { zone: st.zone, division: st.division };
  return null;
}

export interface StationInfo {
  zone: string;
  division: string;
  name: string;
}

export const MAJOR_STATION_MAP: Record<string, StationInfo> = {
  NDLS: { zone: 'Northern Railway', division: 'Delhi', name: 'New Delhi' },
  DLI: { zone: 'Northern Railway', division: 'Delhi', name: 'Old Delhi' },
  NZM: { zone: 'Northern Railway', division: 'Delhi', name: 'Hazrat Nizamuddin' },
  GZB: { zone: 'Northern Railway', division: 'Delhi', name: 'Ghaziabad' },
  LKO: { zone: 'Northern Railway', division: 'Lucknow', name: 'Lucknow NR' },
  MB: { zone: 'Northern Railway', division: 'Moradabad', name: 'Moradabad' },
  UMB: { zone: 'Northern Railway', division: 'Ambala', name: 'Ambala Cantt' },
  CDG: { zone: 'Northern Railway', division: 'Ambala', name: 'Chandigarh' },
  FZR: { zone: 'Northern Railway', division: 'Firozpur', name: 'Firozpur Cantt' },
  ASR: { zone: 'Northern Railway', division: 'Firozpur', name: 'Amritsar' },
  JAT: { zone: 'Northern Railway', division: 'Firozpur', name: 'Jammu Tawi' },
  PRYJ: { zone: 'North Central Railway', division: 'Prayagraj', name: 'Prayagraj Jn' },
  ALD: { zone: 'North Central Railway', division: 'Prayagraj', name: 'Prayagraj (ALD)' },
  CNB: { zone: 'North Central Railway', division: 'Prayagraj', name: 'Kanpur Central' },
  JHS: { zone: 'North Central Railway', division: 'Jhansi', name: 'Jhansi' },
  VGLJ: { zone: 'North Central Railway', division: 'Jhansi', name: 'Virangana Lakshmibai Jhansi' },
  GWL: { zone: 'North Central Railway', division: 'Jhansi', name: 'Gwalior' },
  AGC: { zone: 'North Central Railway', division: 'Agra', name: 'Agra Cantt' },
  MTJ: { zone: 'North Central Railway', division: 'Agra', name: 'Mathura Jn' },
  JP: { zone: 'North Western Railway', division: 'Jaipur', name: 'Jaipur' },
  AII: { zone: 'North Western Railway', division: 'Ajmer', name: 'Ajmer' },
  UDZ: { zone: 'North Western Railway', division: 'Ajmer', name: 'Udaipur City' },
  JU: { zone: 'North Western Railway', division: 'Jodhpur', name: 'Jodhpur' },
  BGKT: { zone: 'North Western Railway', division: 'Jodhpur', name: 'Bhagat Ki Kothi' },
  BKN: { zone: 'North Western Railway', division: 'Bikaner', name: 'Bikaner' },
  KOTA: { zone: 'West Central Railway', division: 'Kota', name: 'Kota' },
  BPL: { zone: 'West Central Railway', division: 'Bhopal', name: 'Bhopal' },
  ET: { zone: 'West Central Railway', division: 'Bhopal', name: 'Itarsi' },
  JBP: { zone: 'West Central Railway', division: 'Jabalpur', name: 'Jabalpur' },
  RTM: { zone: 'Western Railway', division: 'Ratlam', name: 'Ratlam' },
  INDB: { zone: 'Western Railway', division: 'Ratlam', name: 'Indore' },
  UJN: { zone: 'Western Railway', division: 'Ratlam', name: 'Ujjain' },
  ADI: { zone: 'Western Railway', division: 'Ahmedabad', name: 'Ahmedabad' },
  BRC: { zone: 'Western Railway', division: 'Vadodara', name: 'Vadodara' },
  ST: { zone: 'Western Railway', division: 'Mumbai Central', name: 'Surat' },
  BCT: { zone: 'Western Railway', division: 'Mumbai Central', name: 'Mumbai Central' },
  MMCT: { zone: 'Western Railway', division: 'Mumbai Central', name: 'Mumbai Central' },
  CCG: { zone: 'Western Railway', division: 'Mumbai Central', name: 'Churchgate HQ' },
  GRC: { zone: 'South Eastern Railway', division: 'Kolkata HQ', name: 'Garden Reach HQ' },
  RJT: { zone: 'Western Railway', division: 'Rajkot', name: 'Rajkot' },
  BVP: { zone: 'Western Railway', division: 'Bhavnagar', name: 'Bhavnagar' },
  CSMT: { zone: 'Central Railway', division: 'Mumbai', name: 'Mumbai CSMT' },
  KYN: { zone: 'Central Railway', division: 'Mumbai', name: 'Kalyan' },
  LTT: { zone: 'Central Railway', division: 'Mumbai', name: 'Lokmanya Tilak Terminus' },
  DR: { zone: 'Central Railway', division: 'Mumbai', name: 'Dadar' },
  PUNE: { zone: 'Central Railway', division: 'Pune', name: 'Pune' },
  NGP: { zone: 'Central Railway', division: 'Nagpur', name: 'Nagpur' },
  BSL: { zone: 'Central Railway', division: 'Bhusaval', name: 'Bhusaval' },
  SUR: { zone: 'Central Railway', division: 'Solapur', name: 'Solapur' },
  HWH: { zone: 'Eastern Railway', division: 'Howrah', name: 'Howrah' },
  SDAH: { zone: 'Eastern Railway', division: 'Sealdah', name: 'Sealdah' },
  ASN: { zone: 'Eastern Railway', division: 'Asansol', name: 'Asansol' },
  MLDT: { zone: 'Eastern Railway', division: 'Malda', name: 'Malda Town' },
  PNBE: { zone: 'East Central Railway', division: 'Danapur', name: 'Patna Jn' },
  DNR: { zone: 'East Central Railway', division: 'Danapur', name: 'Danapur' },
  DHN: { zone: 'East Central Railway', division: 'Dhanbad', name: 'Dhanbad' },
  DDU: { zone: 'East Central Railway', division: 'Pt. Deen Dayal Upadhyaya', name: 'Pt. DDU Jn' },
  MGS: { zone: 'East Central Railway', division: 'Pt. Deen Dayal Upadhyaya', name: 'Pt. DDU (MGS)' },
  SPJ: { zone: 'East Central Railway', division: 'Samastipur', name: 'Samastipur' },
  SEE: { zone: 'East Central Railway', division: 'Sonpur', name: 'Sonpur' },
  GKP: { zone: 'North Eastern Railway', division: 'Lucknow', name: 'Gorakhpur' },
  BSB: { zone: 'North Eastern Railway', division: 'Varanasi', name: 'Varanasi' },
  IZN: { zone: 'North Eastern Railway', division: 'Izzatnagar', name: 'Izzatnagar' },
  GHY: { zone: 'Northeast Frontier Railway', division: 'Lumding', name: 'Guwahati' },
  KIR: { zone: 'Northeast Frontier Railway', division: 'Katihar', name: 'Katihar' },
  LMG: { zone: 'Northeast Frontier Railway', division: 'Lumding', name: 'Lumding' },
  APDJ: { zone: 'Northeast Frontier Railway', division: 'Alipurduar', name: 'Alipurduar' },
  RNY: { zone: 'Northeast Frontier Railway', division: 'Rangiya', name: 'Rangiya' },
  TSK: { zone: 'Northeast Frontier Railway', division: 'Tinsukia', name: 'Tinsukia' },
  BBS: { zone: 'East Coast Railway', division: 'Khurda Road', name: 'Bhubaneswar' },
  KUR: { zone: 'East Coast Railway', division: 'Khurda Road', name: 'Khurda Road' },
  SBP: { zone: 'East Coast Railway', division: 'Sambalpur', name: 'Sambalpur' },
  VSKP: { zone: 'South Coast Railway', division: 'Visakhapatnam', name: 'Visakhapatnam' },
  MAS: { zone: 'Southern Railway', division: 'Chennai', name: 'MGR Chennai Central' },
  MDU: { zone: 'Southern Railway', division: 'Madurai', name: 'Madurai' },
  PGT: { zone: 'Southern Railway', division: 'Palakkad', name: 'Palakkad' },
  SA: { zone: 'Southern Railway', division: 'Salem', name: 'Salem' },
  TVC: { zone: 'Southern Railway', division: 'Thiruvananthapuram', name: 'Thiruvananthapuram' },
  TPJ: { zone: 'Southern Railway', division: 'Tiruchirappalli', name: 'Tiruchirappalli' },
  SC: { zone: 'South Central Railway', division: 'Secunderabad', name: 'Secunderabad' },
  HYB: { zone: 'South Central Railway', division: 'Hyderabad', name: 'Hyderabad' },
  BZA: { zone: 'South Central Railway', division: 'Vijayawada', name: 'Vijayawada' },
  GTL: { zone: 'South Central Railway', division: 'Guntakal', name: 'Guntakal' },
  GNT: { zone: 'South Central Railway', division: 'Guntur', name: 'Guntur' },
  NED: { zone: 'South Central Railway', division: 'Nanded', name: 'Nanded' },
  KGP: { zone: 'South Eastern Railway', division: 'Kharagpur', name: 'Kharagpur' },
  RNC: { zone: 'South Eastern Railway', division: 'Ranchi', name: 'Ranchi' },
  CKP: { zone: 'South Eastern Railway', division: 'Chakradharpur', name: 'Chakradharpur' },
  TATA: { zone: 'South Eastern Railway', division: 'Chakradharpur', name: 'Tatanagar' },
  ROU: { zone: 'South Eastern Railway', division: 'Chakradharpur', name: 'Rourkela' },
  ADRA: { zone: 'South Eastern Railway', division: 'Adra', name: 'Adra' },
  BSP: { zone: 'South East Central Railway', division: 'Bilaspur', name: 'Bilaspur' },
  R: { zone: 'South East Central Railway', division: 'Raipur', name: 'Raipur' },
  UBL: { zone: 'South Western Railway', division: 'Hubballi', name: 'Hubballi' },
  SBC: { zone: 'South Western Railway', division: 'Bengaluru', name: 'KSR Bengaluru' },
  MYS: { zone: 'South Western Railway', division: 'Mysuru', name: 'Mysuru' },
};

export interface PostResolution {
  post: string;
  department: string;
  defaultGradePay: string;
}

export const POST_ABBREVIATIONS: Array<{ pattern: RegExp; result: PostResolution }> = [
  { pattern: /\b(?:assistant\s*loco\s*pilot|a\.?l\.?p\.?)\b/i, result: { post: 'ALP (Assistant Loco Pilot)', department: 'Mechanical', defaultGradePay: '1900' } },
  { pattern: /\b(?:loco\s*pilot|l\.?p\.?m\.?|l\.?p\.?g\.?|l\.?p\.?)\b/i, result: { post: 'Loco Pilot', department: 'Mechanical', defaultGradePay: '4200' } },
  { pattern: /\b(?:station\s*master|a\.?s\.?m\.?|s\.?m\.?)\b/i, result: { post: 'Station Master', department: 'Operating (Traffic)', defaultGradePay: '4200' } },
  { pattern: /\b(?:goods\s*guard|train\s*manager|sr\.?\s*guard|guard)\b/i, result: { post: 'Train Manager (Goods Guard)', department: 'Operating (Traffic)', defaultGradePay: '2800' } },
  { pattern: /\b(?:points\s*man|pointsman)\b/i, result: { post: 'Pointsman', department: 'Operating (Traffic)', defaultGradePay: '1800' } },
  { pattern: /\b(?:shunting\s*master)\b/i, result: { post: 'Shunting Master', department: 'Operating (Traffic)', defaultGradePay: '2400' } },
  { pattern: /\b(?:section\s*controller|controller)\b/i, result: { post: 'Section Controller', department: 'Operating (Traffic)', defaultGradePay: '4200' } },
  { pattern: /\b(?:traffic\s*assistant|t\.?a\.?)\b/i, result: { post: 'Traffic Assistant', department: 'Operating (Traffic)', defaultGradePay: '2800' } },
  { pattern: /\b(?:track\s*maintainer|track\s*man|trackman|tm-?(?:iv|iii|ii|i|4|3|2|1)?|gangman)\b/i, result: { post: 'Track Maintainer (Trackman)', department: 'Engineering (Civil)', defaultGradePay: '1800' } },
  { pattern: /\b(?:sr\.?\s*c\.?c\.?t\.?c\.?|senior\s*commercial)\b/i, result: { post: 'Senior Commercial cum Ticket Clerk', department: 'Commercial', defaultGradePay: '2800' } },
  { pattern: /\b(?:c\.?c\.?t\.?c\.?|commercial\s*clerk|ticket\s*clerk|\bt\.?c\.?\b|\bc\.?c\.?\b)\b/i, result: { post: 'TC / Ticket Clerk', department: 'Commercial', defaultGradePay: '2000' } },
  { pattern: /\b(?:t\.?t\.?e\.?|travelling\s*ticket)\b/i, result: { post: 'TTE', department: 'Commercial', defaultGradePay: '2400' } },
  { pattern: /\b(?:e\.?c\.?r\.?c\.?)\b/i, result: { post: 'ECRC', department: 'Commercial', defaultGradePay: '2800' } },
  { pattern: /\b(?:goods\s*clerk)\b/i, result: { post: 'Goods Clerk', department: 'Commercial', defaultGradePay: '2800' } },
  { pattern: /\b(?:s\.?s\.?e\.?|senior\s*section\s*engineer)\b/i, result: { post: 'Senior Section Engineer', department: 'Engineering (Civil)', defaultGradePay: '4600' } },
  { pattern: /\b(?:j\.?e\.?\s*(?:p[\s-]?way|civil|works)|p[\s-]?way\s*je)\b/i, result: { post: 'Junior Engineer (P-Way)', department: 'Engineering (Civil)', defaultGradePay: '4200' } },
  { pattern: /\b(?:j\.?e\.?\s*(?:s\s*&\s*t|signal|telecom))\b/i, result: { post: 'Junior Engineer (S&T)', department: 'Signal & Telecom (S&T)', defaultGradePay: '4200' } },
  { pattern: /\b(?:j\.?e\.?\s*(?:elec|trd|trs|electrical))\b/i, result: { post: 'Junior Engineer (Electrical)', department: 'Electrical', defaultGradePay: '4200' } },
  { pattern: /\b(?:j\.?e\.?\s*(?:mech|c\s*&\s*w|mechanical)|junior\s*engineer|\bj\.?e\.?\b)\b/i, result: { post: 'Junior Engineer (Mech)', department: 'Mechanical', defaultGradePay: '4200' } },
  { pattern: /\b(?:signal\s*maintainer|e\.?s\.?m\.?)\b/i, result: { post: 'Signal Maintainer (ESM)', department: 'Signal & Telecom (S&T)', defaultGradePay: '1900' } },
  { pattern: /\b(?:telecom\s*maintainer|t\.?c\.?m\.?)\b/i, result: { post: 'Telecom Maintainer (TCM)', department: 'Signal & Telecom (S&T)', defaultGradePay: '1900' } },
  { pattern: /\b(?:tech(?:nician)?[\s-]*(?:iii|3|ii|2|i|1)?(?:\s*c\s*&\s*w|\s*trd|\s*trs|\s*elec|\s*mech)?)\b/i, result: { post: 'Technician III (C&W)', department: 'Mechanical', defaultGradePay: '1900' } },
  { pattern: /\b(?:c\s*&\s*w|carriage\s*(?:and|&)\s*wagon)\b/i, result: { post: 'Technician III (C&W)', department: 'Mechanical', defaultGradePay: '1900' } },
  { pattern: /\b(?:t\.?r\.?d\.?|t\.?r\.?s\.?|electrician)\b/i, result: { post: 'Technician III (TRD/TRS)', department: 'Electrical', defaultGradePay: '1900' } },
  { pattern: /\b(?:helper|khalasi|peon|safaiwala|group\s*d\s*helper)\b/i, result: { post: 'Helper / Khalasi', department: 'Electrical', defaultGradePay: '1800' } },
  { pattern: /\b(?:jr\.?\s*(?:hindi\s*)?translator|junior\s*(?:hindi\s*)?translator|j\.?h\.?t\.?)\b/i, result: { post: 'Junior Translator (Rajbhasha)', department: 'Rajbhasha (Official Language)', defaultGradePay: '4200' } },
  { pattern: /\b(?:sr\.?\s*(?:hindi\s*)?translator|senior\s*(?:hindi\s*)?translator|s\.?h\.?t\.?)\b/i, result: { post: 'Senior Translator (Rajbhasha)', department: 'Rajbhasha (Official Language)', defaultGradePay: '4600' } },
  { pattern: /\b(?:hindi\s*typist|rajbhasha\s*assistant)\b/i, result: { post: 'Hindi Typist', department: 'Rajbhasha (Official Language)', defaultGradePay: '1900' } },
  { pattern: /\b(?:chief\s*o\.?s\.?|ch\.?\s*o\.?s\.?|\bcos\b)\b/i, result: { post: 'Chief Office Superintendent', department: 'Personnel', defaultGradePay: '4600' } },
  { pattern: /\b(?:s\s*&\s*w\.?i\.?|staff\s*(?:&|and)\s*welfare\s*inspector|welfare\s*inspector)\b/i, result: { post: 'Staff & Welfare Inspector', department: 'Personnel', defaultGradePay: '4200' } },
  { pattern: /\b(?:law\s*assistant|chief\s*law\s*assistant|c\.?l\.?a\.?)\b/i, result: { post: 'Law Assistant', department: 'General Administration', defaultGradePay: '4600' } },
  { pattern: /\b(?:stenographer|steno)\b/i, result: { post: 'Stenographer', department: 'General Administration', defaultGradePay: '2400' } },
  { pattern: /\b(?:j\.?a\.?a\.?|junior\s*accounts\s*assistant)\b/i, result: { post: 'Junior Accounts Assistant (JAA)', department: 'Accounts', defaultGradePay: '2800' } },
  { pattern: /\b(?:accounts\s*clerk)\b/i, result: { post: 'Accounts Clerk', department: 'Accounts', defaultGradePay: '1900' } },
  { pattern: /\b(?:accounts\s*assistant|a\.?a\.?)\b/i, result: { post: 'Accounts Assistant', department: 'Accounts', defaultGradePay: '4200' } },
  { pattern: /\b(?:trains?\s*clerk|\bt\.?n\.?c\.?)\b/i, result: { post: 'Trains Clerk (TNC)', department: 'Operating (Traffic)', defaultGradePay: '1900' } },
  { pattern: /\b(?:master\s*craftsman|m\.?c\.?m\.?|sr\.?\s*tech(?:nician)?)\b/i, result: { post: 'Senior Technician (MCM)', department: 'Mechanical', defaultGradePay: '4200' } },
  { pattern: /\b(?:health\s*(?:&|and)?\s*malaria\s*inspector|health\s*inspector|malaria\s*inspector|h\s*&\s*m\.?i\.?)\b/i, result: { post: 'Health & Malaria Inspector', department: 'Medical', defaultGradePay: '4200' } },
  { pattern: /\b(?:c\.?m\.?a\.?|c\.?m\.?s\.?|chemical\s*(?:&|and)\s*metallurgical)\b/i, result: { post: 'Chemical & Metallurgical Assistant (CMA)', department: 'Mechanical', defaultGradePay: '4200' } },
  { pattern: /\b(?:office\s*superintendent|\bo\.?s\.?\b)\b/i, result: { post: 'Office Superintendent', department: 'Personnel', defaultGradePay: '4200' } },
  { pattern: /\b(?:sr\.?\s*clerk|senior\s*clerk)\b/i, result: { post: 'Senior Clerk', department: 'General Administration', defaultGradePay: '2800' } },
  { pattern: /\b(?:jr\.?\s*clerk|junior\s*clerk|clerk)\b/i, result: { post: 'Junior Clerk', department: 'General Administration', defaultGradePay: '1900' } },
  { pattern: /\b(?:fitter|welder|blacksmith|carpenter|painter|machinist)\b/i, result: { post: 'Technician III', department: 'Mechanical', defaultGradePay: '1900' } },
  { pattern: /\b(?:keyman|mate|gatekeeper|trollyman|patrolman)\b/i, result: { post: 'Track Maintainer / Engineering Staff', department: 'Engineering (Civil)', defaultGradePay: '1800' } },
  { pattern: /\b(?:d\.?m\.?s\.?|depot\s*material)\b/i, result: { post: 'Depot Material Superintendent (DMS)', department: 'Stores', defaultGradePay: '4200' } },
  { pattern: /\b(?:nursing\s*(?:officer|superintendent)|staff\s*nurse)\b/i, result: { post: 'Nursing Officer', department: 'Medical', defaultGradePay: '4600' } },
  { pattern: /\b(?:pharmacist)\b/i, result: { post: 'Pharmacist', department: 'Medical', defaultGradePay: '2800' } },
  { pattern: /\b(?:hospital\s*attendant|dresser|lab\s*assistant)\b/i, result: { post: 'Hospital Attendant', department: 'Medical', defaultGradePay: '1800' } },
  { pattern: /\b(?:r\.?p\.?f\.?|sub[\s-]*inspector|head\s*constable|constable)\b/i, result: { post: 'Constable (RPF)', department: 'Security (RPF)', defaultGradePay: '2000' } },
];

export function resolvePostAndDepartment(text: string): PostResolution | null {
  if (!text) return null;
  for (const entry of POST_ABBREVIATIONS) {
    if (entry.pattern.test(text)) {
      const res = { ...entry.result };
      // Refine department when explicit dept keyword appears alongside generic Technician/JE
      if (/tech|je|sse/i.test(res.post)) {
        if (/\b(?:s\s*&\s*t|signal|telecom)\b/i.test(text)) res.department = 'Signal & Telecom (S&T)';
        else if (/\b(?:elec|electrical|trd|trs)\b/i.test(text)) res.department = 'Electrical';
        else if (/\b(?:p[\s-]?way|civil|works|eng(?:g|ineering)?)\b/i.test(text)) res.department = 'Engineering (Civil)';
        else if (/\b(?:mech|mechanical|c\s*&\s*w|diesel|carriage|wagon)\b/i.test(text)) res.department = 'Mechanical';
      }
      return res;
    }
  }
  return null;
}

export const PAY_LEVEL_TO_GP: Record<string, string> = {
  '1': '1800',
  '2': '1900',
  '3': '2000',
  '4': '2400',
  '5': '2800',
  '6': '4200',
  '7': '4600',
  '8': '4800',
  '9': '5400',
  '10': '5400-10',
  'group d': '1800',
  'group-d': '1800',
};

export const BASIC_PAY_TO_GP: Record<string, string> = {
  '18000': '1800',
  '19900': '1900',
  '21700': '2000',
  '25500': '2400',
  '29200': '2800',
  '35400': '4200',
  '44900': '4600',
  '47600': '4800',
  '53100': '5400',
  '56100': '5400',
};

export const HINDI_RAILWAY_MAP: Record<string, string> = {
  'राजभाषा': 'Rajbhasha',
  'चर्चगेट': 'Churchgate',
  'मुंबई सेंट्रल': 'Mumbai Central',
  'मुंबई': 'Mumbai',
  'जयपुर': 'Jaipur',
  'अजमेर': 'Ajmer',
  'जोधपुर': 'Jodhpur',
  'बीकानेर': 'Bikaner',
  'कोटा': 'Kota',
  'भोपाल': 'Bhopal',
  'जबलपुर': 'Jabalpur',
  'रतलाम': 'Ratlam',
  'अहमदाबाद': 'Ahmedabad',
  'वडोदरा': 'Vadodara',
  'राजकोट': 'Rajkot',
  'भावनगर': 'Bhavnagar',
  'सूरत': 'Surat',
  'दिल्ली': 'Delhi',
  'नई दिल्ली': 'New Delhi',
  'लखनऊ': 'Lucknow',
  'गोरखपुर': 'Gorakhpur',
  'प्रयागराज': 'Prayagraj',
  'इलाहाबाद': 'Prayagraj',
  'वाराणसी': 'Varanasi',
  'बनारस': 'Varanasi',
  'आगरा': 'Agra',
  'झांसी': 'Jhansi',
  'मुरादाबाद': 'Moradabad',
  'अंबाला': 'Ambala',
  'फिरोजपुर': 'Firozpur',
  'कोलकाता': 'Kolkata',
  'हावड़ा': 'Howrah',
  'सियालदह': 'Sealdah',
  'पटना': 'Patna',
  'दानापुर': 'Danapur',
  'धनबाद': 'Dhanbad',
  'नागपुर': 'Nagpur',
  'पुणे': 'Pune',
  'चेन्नई': 'Chennai',
  'बेंगलुरु': 'Bengaluru',
  'हैदराबाद': 'Hyderabad',
  'सिकंदराबाद': 'Secunderabad',
  'रांची': 'Ranchi',
  'बिलासपुर': 'Bilaspur',
  'रायपुर': 'Raipur',
  'राजस्थान': 'Rajasthan',
  'गुजरात': 'Gujarat',
  'उत्तर प्रदेश': 'Uttar Pradesh',
  'बिहार': 'Bihar',
  'मध्य प्रदेश': 'Madhya Pradesh',
  'महाराष्ट्र': 'Maharashtra',
  'लेखा': 'Accounts',
  'वाणिज्य': 'Commercial',
  'परिचालन': 'Operating',
  'यांत्रिक': 'Mechanical',
  'विद्युत': 'Electrical',
  'कार्मिक': 'Personnel',
  'चिकित्सा': 'Medical',
  'भंडार': 'Stores',
  'सुरक्षा': 'Security',
  'सिग्नल': 'Signal',
  'विभाग': 'Department',
  'स्टेशन': 'Station',
  'मण्डल': 'Division',
  'मंडल': 'Division',
  'पद': 'Post',
  'नाम': 'Name',
};

export const STATE_TO_ZONES_MAP: Record<string, string[]> = {
  rajasthan: ['North Western Railway'],
  gujarat: ['Western Railway'],
  bihar: ['East Central Railway'],
  'uttar pradesh': ['Northern Railway', 'North Central Railway', 'North Eastern Railway'],
  up: ['Northern Railway', 'North Central Railway', 'North Eastern Railway'],
  'madhya pradesh': ['West Central Railway'],
  mp: ['West Central Railway'],
  maharashtra: ['Central Railway', 'Western Railway'],
  'west bengal': ['Eastern Railway', 'South Eastern Railway'],
  bengal: ['Eastern Railway', 'South Eastern Railway'],
  odisha: ['East Coast Railway'],
  orissa: ['East Coast Railway'],
  punjab: ['Northern Railway'],
  haryana: ['Northern Railway'],
  'tamil nadu': ['Southern Railway'],
  karnataka: ['South Western Railway'],
  telangana: ['South Central Railway'],
  'andhra pradesh': ['South Central Railway', 'South Coast Railway'],
  andhra: ['South Central Railway', 'South Coast Railway'],
  jharkhand: ['East Central Railway', 'South Eastern Railway'],
  assam: ['Northeast Frontier Railway'],
};

export const SPECIAL_RAILWAY_UNITS: Record<string, string> = {
  'konkan railway': 'Konkan Railway',
  krcl: 'Konkan Railway',
  clw: 'Chittaranjan Locomotive Works (CLW)',
  icf: 'Integral Coach Factory (ICF)',
  rcf: 'Rail Coach Factory (RCF)',
  blw: 'Banaras Locomotive Works (BLW)',
  dlw: 'Banaras Locomotive Works (BLW)',
  mcf: 'Modern Coach Factory (MCF)',
  rwf: 'Rail Wheel Factory (RWF)',
  plw: 'Patiala Locomotive Works (PLW)',
  rdso: 'RDSO Lucknow',
};

// ============================================================================
// Geographic Proximity Graph for Smart Search ("Nearby / Aas-Paas ke Mutual")
// ============================================================================

export const NEARBY_DIVISIONS_MAP: Record<string, string[]> = {
  Jaipur: ['Ajmer', 'Kota', 'Agra', 'Delhi', 'Bikaner', 'Jodhpur'],
  Ajmer: ['Jaipur', 'Jodhpur', 'Kota', 'Ahmedabad', 'Ratlam', 'Bikaner'],
  Jodhpur: ['Ajmer', 'Bikaner', 'Jaipur', 'Ahmedabad', 'Rajkot'],
  Bikaner: ['Jaipur', 'Jodhpur', 'Ajmer', 'Ambala', 'Delhi', 'Firozpur'],
  Kota: ['Jaipur', 'Ajmer', 'Bhopal', 'Ratlam', 'Agra', 'Jhansi'],
  Delhi: ['Ambala', 'Moradabad', 'Agra', 'Jaipur', 'Bikaner', 'Lucknow'],
  Ambala: ['Delhi', 'Firozpur', 'Moradabad', 'Bikaner', 'Jaipur'],
  Firozpur: ['Ambala', 'Bikaner', 'Delhi', 'Moradabad'],
  Moradabad: ['Delhi', 'Lucknow', 'Izzatnagar', 'Ambala', 'Agra'],
  Lucknow: ['Varanasi', 'Prayagraj', 'Moradabad', 'Izzatnagar', 'Jhansi', 'Agra'],
  Izzatnagar: ['Moradabad', 'Lucknow', 'Agra', 'Delhi', 'Varanasi'],
  Agra: ['Delhi', 'Jhansi', 'Jaipur', 'Kota', 'Prayagraj', 'Lucknow'],
  Jhansi: ['Agra', 'Bhopal', 'Prayagraj', 'Jabalpur', 'Kota', 'Lucknow'],
  Prayagraj: ['Lucknow', 'Varanasi', 'Jhansi', 'Agra', 'Pt. Deen Dayal Upadhyaya', 'Jabalpur'],
  Varanasi: ['Lucknow', 'Prayagraj', 'Pt. Deen Dayal Upadhyaya', 'Danapur', 'Sonpur', 'Samastipur'],
  'Pt. Deen Dayal Upadhyaya': ['Varanasi', 'Prayagraj', 'Danapur', 'Dhanbad', 'Sonpur', 'Jabalpur'],
  Danapur: ['Sonpur', 'Samastipur', 'Pt. Deen Dayal Upadhyaya', 'Dhanbad', 'Varanasi', 'Malda'],
  Sonpur: ['Danapur', 'Samastipur', 'Varanasi', 'Pt. Deen Dayal Upadhyaya', 'Katihar'],
  Samastipur: ['Danapur', 'Sonpur', 'Katihar', 'Malda', 'Varanasi'],
  Dhanbad: ['Asansol', 'Adra', 'Danapur', 'Pt. Deen Dayal Upadhyaya', 'Ranchi', 'Howrah'],
  Howrah: ['Sealdah', 'Kharagpur', 'Asansol', 'Kolkata Metro', 'Dhanbad', 'Adra'],
  Sealdah: ['Howrah', 'Kolkata Metro', 'Malda', 'Asansol', 'Kharagpur'],
  Asansol: ['Howrah', 'Dhanbad', 'Malda', 'Adra', 'Sealdah', 'Danapur'],
  Malda: ['Sealdah', 'Asansol', 'Katihar', 'Danapur', 'Howrah', 'Alipurduar'],
  'Kolkata Metro': ['Howrah', 'Sealdah', 'Kharagpur'],
  Kharagpur: ['Howrah', 'Adra', 'Chakradharpur', 'Khurda Road', 'Sealdah'],
  Adra: ['Asansol', 'Dhanbad', 'Kharagpur', 'Chakradharpur', 'Ranchi'],
  Ranchi: ['Chakradharpur', 'Adra', 'Dhanbad', 'Bilaspur', 'Pt. Deen Dayal Upadhyaya'],
  Chakradharpur: ['Ranchi', 'Adra', 'Kharagpur', 'Bilaspur', 'Sambalpur'],
  'Khurda Road': ['Sambalpur', 'Waltair', 'Visakhapatnam', 'Kharagpur', 'Chakradharpur'],
  Sambalpur: ['Khurda Road', 'Bilaspur', 'Raipur', 'Chakradharpur', 'Waltair'],
  Waltair: ['Visakhapatnam', 'Khurda Road', 'Vijayawada', 'Sambalpur', 'Raipur'],
  Visakhapatnam: ['Waltair', 'Khurda Road', 'Vijayawada', 'Sambalpur', 'Guntur'],
  Bilaspur: ['Raipur', 'Nagpur', 'Jabalpur', 'Sambalpur', 'Chakradharpur', 'Ranchi'],
  Raipur: ['Bilaspur', 'Nagpur', 'Sambalpur', 'Waltair', 'Jabalpur'],
  Jabalpur: ['Bhopal', 'Jhansi', 'Prayagraj', 'Nagpur', 'Bilaspur', 'Kota'],
  Bhopal: ['Jabalpur', 'Kota', 'Jhansi', 'Ratlam', 'Nagpur', 'Bhusaval'],
  Ratlam: ['Ahmedabad', 'Vadodara', 'Kota', 'Bhopal', 'Ajmer', 'Bhusaval'],
  Ahmedabad: ['Vadodara', 'Rajkot', 'Bhavnagar', 'Ratlam', 'Ajmer', 'Mumbai Central'],
  Vadodara: ['Ahmedabad', 'Mumbai Central', 'Ratlam', 'Mumbai', 'Bhavnagar', 'Rajkot'],
  Rajkot: ['Ahmedabad', 'Bhavnagar', 'Vadodara', 'Jodhpur'],
  Bhavnagar: ['Ahmedabad', 'Rajkot', 'Vadodara', 'Mumbai Central'],
  'Mumbai Central': ['Mumbai', 'Vadodara', 'Ahmedabad', 'Pune', 'Ratlam', 'Bhusaval'],
  Mumbai: ['Mumbai Central', 'Pune', 'Bhusaval', 'Vadodara', 'Solapur', 'Ahmedabad'],
  Pune: ['Mumbai', 'Solapur', 'Mumbai Central', 'Bhusaval', 'Hubballi', 'Nanded'],
  Bhusaval: ['Mumbai', 'Nagpur', 'Bhopal', 'Pune', 'Solapur', 'Nanded'],
  Solapur: ['Pune', 'Hyderabad', 'Secunderabad', 'Nanded', 'Hubballi', 'Mumbai'],
  Nagpur: ['Bilaspur', 'Raipur', 'Bhusaval', 'Bhopal', 'Jabalpur', 'Secunderabad'],
  Nanded: ['Secunderabad', 'Hyderabad', 'Solapur', 'Bhusaval', 'Nagpur', 'Pune'],
  Secunderabad: ['Hyderabad', 'Vijayawada', 'Guntur', 'Guntakal', 'Nanded', 'Nagpur'],
  Hyderabad: ['Secunderabad', 'Guntakal', 'Solapur', 'Nanded', 'Guntur', 'Vijayawada'],
  Vijayawada: ['Guntur', 'Secunderabad', 'Visakhapatnam', 'Chennai', 'Guntakal', 'Waltair'],
  Guntur: ['Vijayawada', 'Secunderabad', 'Guntakal', 'Hyderabad', 'Chennai'],
  Guntakal: ['Hyderabad', 'Secunderabad', 'Bengaluru', 'Chennai', 'Hubballi', 'Guntur'],
  Chennai: ['Salem', 'Tiruchirappalli', 'Bengaluru', 'Guntakal', 'Vijayawada', 'Madurai'],
  Salem: ['Chennai', 'Palakkad', 'Bengaluru', 'Tiruchirappalli', 'Madurai', 'Mysuru'],
  Tiruchirappalli: ['Madurai', 'Chennai', 'Salem', 'Palakkad', 'Thiruvananthapuram'],
  Madurai: ['Tiruchirappalli', 'Thiruvananthapuram', 'Salem', 'Palakkad', 'Chennai'],
  Palakkad: ['Salem', 'Mysuru', 'Thiruvananthapuram', 'Madurai', 'Tiruchirappalli'],
  Thiruvananthapuram: ['Madurai', 'Palakkad', 'Tiruchirappalli', 'Salem'],
  Bengaluru: ['Mysuru', 'Hubballi', 'Salem', 'Chennai', 'Guntakal', 'Hyderabad'],
  Mysuru: ['Bengaluru', 'Palakkad', 'Salem', 'Hubballi', 'Chennai'],
  Hubballi: ['Bengaluru', 'Mysuru', 'Solapur', 'Pune', 'Guntakal', 'Hyderabad'],
  Katihar: ['Alipurduar', 'Malda', 'Samastipur', 'Sonpur', 'Rangiya'],
  Alipurduar: ['Katihar', 'Rangiya', 'Malda', 'Lumding'],
  Rangiya: ['Alipurduar', 'Lumding', 'Tinsukia', 'Katihar'],
  Lumding: ['Rangiya', 'Tinsukia', 'Alipurduar', 'Katihar'],
  Tinsukia: ['Lumding', 'Rangiya', 'Alipurduar'],
};

export const NEARBY_ZONES_MAP: Record<string, string[]> = {
  'North Western Railway': ['Northern Railway', 'West Central Railway', 'Western Railway', 'North Central Railway'],
  'Northern Railway': ['North Western Railway', 'North Central Railway', 'North Eastern Railway', 'West Central Railway'],
  'North Central Railway': ['Northern Railway', 'North Eastern Railway', 'West Central Railway', 'East Central Railway'],
  'North Eastern Railway': ['Northern Railway', 'North Central Railway', 'East Central Railway', 'Northeast Frontier Railway'],
  'East Central Railway': ['North Eastern Railway', 'Eastern Railway', 'South Eastern Railway', 'North Central Railway'],
  'Eastern Railway': ['East Central Railway', 'South Eastern Railway', 'Metro Railway Kolkata', 'Northeast Frontier Railway'],
  'Metro Railway Kolkata': ['Eastern Railway', 'South Eastern Railway'],
  'Northeast Frontier Railway': ['Eastern Railway', 'East Central Railway', 'North Eastern Railway'],
  'South Eastern Railway': ['Eastern Railway', 'East Coast Railway', 'South East Central Railway', 'East Central Railway'],
  'East Coast Railway': ['South Eastern Railway', 'South Coast Railway', 'South Central Railway', 'South East Central Railway'],
  'South East Central Railway': ['Central Railway', 'West Central Railway', 'South Eastern Railway', 'East Coast Railway'],
  'West Central Railway': ['Western Railway', 'North Western Railway', 'North Central Railway', 'Central Railway', 'South East Central Railway'],
  'Western Railway': ['Central Railway', 'West Central Railway', 'North Western Railway'],
  'Central Railway': ['Western Railway', 'West Central Railway', 'South East Central Railway', 'South Central Railway', 'South Western Railway'],
  'South Central Railway': ['Central Railway', 'South Coast Railway', 'Southern Railway', 'South Western Railway', 'East Coast Railway'],
  'South Coast Railway': ['South Central Railway', 'East Coast Railway', 'Southern Railway'],
  'Southern Railway': ['South Western Railway', 'South Central Railway', 'South Coast Railway'],
  'South Western Railway': ['Southern Railway', 'Central Railway', 'South Central Railway'],
};

const MULTI_ZONE_DIVISION_MAP: Record<string, string[]> = {
  lucknow: ['Northern Railway', 'North Eastern Railway'],
  mumbai: ['Central Railway', 'Western Railway'],
  'mumbai central': ['Central Railway', 'Western Railway'],
  nagpur: ['Central Railway', 'South East Central Railway'],
  vijayawada: ['South Central Railway', 'South Coast Railway'],
  guntur: ['South Central Railway', 'South Coast Railway'],
  guntakal: ['South Central Railway', 'South Coast Railway'],
};

/**
 * Returns ALL railway zones associated with a division/hub name so dual-zone
 * hubs like Mumbai (CR/WR), Lucknow (NR/NER), and Nagpur (CR/SECR) match cleanly.
 */
export function getAllZonesForDivision(divisionName?: string): string[] {
  if (!divisionName) return [];
  const raw = divisionName.trim().toLowerCase().replace(/\s+div(?:ision)?$/i, '').trim();
  if (!raw) return [];
  const resolved = findZoneByDivision(raw);
  const canonical = (resolved?.division || raw).toLowerCase();

  if (MULTI_ZONE_DIVISION_MAP[canonical]) {
    return [...MULTI_ZONE_DIVISION_MAP[canonical]];
  }
  if (MULTI_ZONE_DIVISION_MAP[raw]) {
    return [...MULTI_ZONE_DIVISION_MAP[raw]];
  }

  const zones: string[] = [];
  for (const z of RAILWAY_ZONES) {
    if (z.divisions.some((d) => d.toLowerCase() === canonical || d.toLowerCase() === raw)) {
      if (!zones.includes(z.name)) zones.push(z.name);
    }
  }
  if (zones.length === 0 && resolved?.zone) {
    zones.push(resolved.zone);
  }
  return zones;
}

/**
 * Proximity rank between two divisions:
 *  0  => exact same canonical division
 *  1..6 => position+1 in NEARBY_DIVISIONS_MAP
 *  -1 => not nearby
 */
export function getDivisionProximityRank(divA?: string, divB?: string): number {
  if (!divA || !divB) return -1;
  const canonA = findZoneByDivision(divA)?.division || divA.trim();
  const canonB = findZoneByDivision(divB)?.division || divB.trim();
  if (!canonA || !canonB) return -1;
  if (canonA.toLowerCase() === canonB.toLowerCase()) return 0;

  const listA = NEARBY_DIVISIONS_MAP[canonA] || [];
  const idxA = listA.findIndex((d) => d.toLowerCase() === canonB.toLowerCase());
  if (idxA !== -1) return idxA + 1;

  const listB = NEARBY_DIVISIONS_MAP[canonB] || [];
  const idxB = listB.findIndex((d) => d.toLowerCase() === canonA.toLowerCase());
  if (idxB !== -1) return idxB + 1;

  return -1;
}

export function areDivisionsNearby(divA?: string, divB?: string): boolean {
  return getDivisionProximityRank(divA, divB) >= 0;
}

export function getNearbyDivisions(division?: string, zone?: string): ZoneDivisionMatch[] {
  const results: ZoneDivisionMatch[] = [];
  const seen = new Set<string>();
  const addDiv = (divName: string) => {
    const match = findZoneByDivision(divName);
    if (!match) return;
    const key = `${match.zone}|${match.division}`;
    if (seen.has(key)) return;
    if (division && match.division.toLowerCase() === division.toLowerCase()) return;
    seen.add(key);
    results.push(match);
  };

  if (division) {
    // Preserve closest-first order from NEARBY_DIVISIONS_MAP
    const canonical = findZoneByDivision(division)?.division || division;
    const directNeighbors = NEARBY_DIVISIONS_MAP[canonical] || [];
    for (const d of directNeighbors) addDiv(d);

    // Fill remaining slots from same-zone then bordering-zone divisions
    if (results.length < 6 && zone) {
      for (const sameZoneDiv of getDivisionsForZone(zone)) {
        addDiv(sameZoneDiv);
        if (results.length >= 6) break;
      }
    }
    if (results.length < 6 && zone) {
      for (const nZone of NEARBY_ZONES_MAP[zone] || []) {
        for (const d of getDivisionsForZone(nZone).slice(0, 2)) {
          addDiv(d);
          if (results.length >= 6) break;
        }
        if (results.length >= 6) break;
      }
    }
  } else if (zone) {
    // Zone-only search (e.g. "NWR"): return divisions from BORDERING zones, not the same zone's own divisions
    for (const nZone of NEARBY_ZONES_MAP[zone] || []) {
      for (const d of getDivisionsForZone(nZone).slice(0, 2)) {
        addDiv(d);
        if (results.length >= 6) break;
      }
      if (results.length >= 6) break;
    }
  }

  return results.slice(0, 6);
}

const NON_PERSON_NAME_RE =
  /(?:channel|group|mutual\s*transfer|all\s*zone|railway\s*(?:zone|group|mutual|transfer)|indian\s*railways|\badmin\b|\bbot\b|group\s*member|transfer\s*hub|forward|http|www\.|@|t\.me|wa\.me|official|broadcast|update|news|portal|telegram|whatsapp|facebook)/i;

/**
 * Ensures channel/group/bot names (e.g. "Mutual Transfer All Zone - Channel")
 * are never displayed as employee names in the public directory.
 */
export function sanitizeEmployeeDisplayName(name?: string, post?: string, division?: string): string {
  const cleaned = String(name || '')
    .replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const looksInvalid =
    !cleaned ||
    cleaned.length < 2 ||
    cleaned.length > 38 ||
    /^[+\d(]/.test(cleaned) ||
    NON_PERSON_NAME_RE.test(cleaned);

  if (!looksInvalid) {
    return cleaned;
  }

  const cleanPost = post && post !== 'Unspecified' ? post.split('(')[0].trim() : '';
  const cleanDiv = division && division !== 'Unspecified' ? division.trim() : '';

  if (cleanPost && cleanDiv) return `${cleanPost} • ${cleanDiv}`;
  if (cleanPost) return `${cleanPost} (Employee)`;
  if (cleanDiv) return `Railway Employee • ${cleanDiv}`;
  return 'Railway Employee';
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Official Indian Railways Post-to-Post Cadre Equivalence Matrix
 * Aligned with: IREM Vol-I Para 226, RBE 08/2019 (same corresponding cadre),
 * RBE 28/2018 (CCTC/TC/TTE/CC/ECRC merged commercial cadre),
 * RBE 99/2018 & RBE 67/2025 (Level-1 GP ₹1800 cross-department relaxation).
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

export type RailwayCadreId =
  | 'ALP_RUNNING'
  | 'STATION_MASTER'
  | 'TRAIN_MANAGER'
  | 'CCTC_COMMERCIAL'
  | 'SECTION_CONTROLLER'
  | 'TRAINS_CLERK'
  | 'POINTSMAN'
  | 'TRACKMAN'
  | 'TECH_MECH_CW'
  | 'TECH_ELEC_TRD'
  | 'TECH_ELEC_TRS'
  | 'TECH_ELEC_POWER'
  | 'TECH_SIGNAL_ESM'
  | 'TECH_TELECOM_TCM'
  | 'TECH_GENERIC'
  | 'JE_PWAY'
  | 'JE_WORKS'
  | 'JE_SIGNAL'
  | 'JE_TELECOM'
  | 'JE_MECH'
  | 'JE_ELEC'
  | 'JE_GENERIC'
  | 'CLERK_MINISTERIAL'
  | 'RPF_SECURITY'
  | 'MEDICAL_NURSING'
  | 'MEDICAL_PHARMACIST'
  | 'MEDICAL_LAB_HEALTH'
  | 'HELPER_LEVEL1'
  | 'UNSPECIFIED';

const CADRE_LABELS: Record<RailwayCadreId, string> = {
  ALP_RUNNING: 'ALP / Loco Pilot (Running)',
  STATION_MASTER: 'Station Master (SM / ASM / SS)',
  TRAIN_MANAGER: 'Train Manager (Guard)',
  CCTC_COMMERCIAL: 'CCTC / TC / TTE / Commercial Clerk',
  SECTION_CONTROLLER: 'Section Controller',
  TRAINS_CLERK: 'Trains Clerk (TNC)',
  POINTSMAN: 'Pointsman / Shuntman / Cabinman',
  TRACKMAN: 'Trackman / Track Maintainer',
  TECH_MECH_CW: 'Technician (Mech / C&W / Fitter)',
  TECH_ELEC_TRD: 'Technician (TRD / OHE / PSI)',
  TECH_ELEC_TRS: 'Technician (TRS / Elec Loco)',
  TECH_ELEC_POWER: 'Technician (Power / AC / TL)',
  TECH_SIGNAL_ESM: 'Signal Maintainer (ESM / Sig Tech)',
  TECH_TELECOM_TCM: 'Telecom Maintainer (TCM / Tele Tech)',
  TECH_GENERIC: 'Technician (Trade Unspecified)',
  JE_PWAY: 'JE / SSE (P.Way)',
  JE_WORKS: 'JE / SSE (Works / Bridge)',
  JE_SIGNAL: 'JE / SSE (Signal)',
  JE_TELECOM: 'JE / SSE (Telecom)',
  JE_MECH: 'JE / SSE (Mechanical / C&W)',
  JE_ELEC: 'JE / SSE (Electrical)',
  JE_GENERIC: 'JE / SSE (Wing Unspecified)',
  CLERK_MINISTERIAL: 'Ministerial Clerk / OS / Accounts / Steno',
  RPF_SECURITY: 'RPF (Constable / HC / SI)',
  MEDICAL_NURSING: 'Nursing Officer / Staff Nurse',
  MEDICAL_PHARMACIST: 'Pharmacist',
  MEDICAL_LAB_HEALTH: 'Health / Lab / Paramedical',
  HELPER_LEVEL1: 'Level-1 Helper / Assistant / Khalasi',
  UNSPECIFIED: 'Unspecified Post',
};

export interface ResolvedPostCadre {
  cadreId: RailwayCadreId;
  label: string;
  isLevel1: boolean;
  normalizedDept: string;
}

export function resolvePostCadre(
  post?: string,
  department?: string,
  gradePay?: string
): ResolvedPostCadre {
  const gpDigits = String(gradePay || '').replace(/\D/g, '');
  const isLevel1 = gpDigits === '1800';
  const normDept = department ? normalizeDepartment(department) : '';
  const p = String(post || '').toLowerCase().trim();
  const d = normDept.toLowerCase();
  const combined = `${p} ${d}`;

  const make = (cadreId: RailwayCadreId): ResolvedPostCadre => ({
    cadreId,
    label: CADRE_LABELS[cadreId],
    isLevel1,
    normalizedDept: normDept,
  });

  if (!p || p === 'unspecified' || p === 'railway staff' || p === 'employee') {
    return make('UNSPECIFIED');
  }

  // 1. Running Staff — ALP / Loco Pilot / Shunter (before Mechanical/Electrical checks)
  if (/\b(alp|asst\.?\s*loco|assistant\s*loco|sr\.?\s*alp|loco\s*pilot|lps|lpg|lpm|shunter)\b/i.test(p)) {
    return make('ALP_RUNNING');
  }

  // 2. RPF / Security
  if (/\b(rpf|rps|constable|head\s*constable|\bhc\b|\basi\b|\bsi\b|\bipf\b)\b/i.test(p) || d.includes('security') || d.includes('rpf')) {
    return make('RPF_SECURITY');
  }

  // 3. Medical & Paramedical
  if (/\b(nurs|staff\s*nurse|nursing\s*officer)\b/i.test(p)) return make('MEDICAL_NURSING');
  if (/\b(pharmacist|pharma)\b/i.test(p)) return make('MEDICAL_PHARMACIST');
  if (/\b(lab\s*tech|lab\s*assistant|health\s*inspector|malaria|radiographer|physiotherapist|ecg\s*tech|optometrist)\b/i.test(p)) {
    return make('MEDICAL_LAB_HEALTH');
  }

  // 4. Station Master / ASM / SS
  if (/\b(station\s*master|asst\.?\s*station|assistant\s*station|station\s*superintendent|\bsm\b|\basm\b|\bss\b)\b/i.test(p)) {
    return make('STATION_MASTER');
  }

  // 5. Train Manager / Guard
  if (/\b(train\s*manager|goods\s*guard|passenger\s*guard|mail\s*guard|express\s*guard|\bguard\b|\bgd\b)\b/i.test(p)) {
    return make('TRAIN_MANAGER');
  }

  // 6. Section Controller & Trains Clerk
  if (/\b(section\s*controller|dy\.?\s*chief\s*controller|controller|\bscnl\b)\b/i.test(p)) {
    return make('SECTION_CONTROLLER');
  }
  if (/\b(trains?\s*clerk|\btnc\b)\b/i.test(p)) {
    return make('TRAINS_CLERK');
  }

  // 7. Commercial merged cadre (RBE 28/2018: CCTC / TC / TTE / CC / ECRC / Booking / Goods / Parcel Clerk)
  if (
    /\b(cctc|ticket\s*clerk|ticket\s*collector|ticket\s*examiner|\btc\b|\btte\b|ecrc|commercial\s*clerk|sr\.?\s*cc|cc\b|booking\s*clerk|goods\s*clerk|parcel\s*clerk|enquiry\s*cum\s*reservation|commercial\s*cum)\b/i.test(p)
  ) {
    return make('CCTC_COMMERCIAL');
  }

  // 8. Pointsman / Shuntman / Cabinman / Leverman
  if (/\b(points\s*man|pointsman|shunt\s*man|shuntman|cabin\s*man|cabinman|lever\s*man|leverman)\b/i.test(p)) {
    return make('POINTSMAN');
  }

  // 9. Trackman / Track Maintainer / Keyman / Mate / Gateman
  if (/\b(track\s*man|trackman|track\s*maintainer|tm[\s-]*[iv1-4]|key\s*man|keyman|patrol\s*man|\bmate\b|gate\s*man|gateman)\b/i.test(p)) {
    return make('TRACKMAN');
  }

  // 10. JE / SSE (before generic Technician)
  if (/\b(\bje\b|junior\s*engineer|\bsse\b|senior\s*section\s*engineer|section\s*engineer)\b/i.test(p)) {
    if (/\b(p\.?\s*way|permanent\s*way|track|civil)\b/i.test(combined)) return make('JE_PWAY');
    if (/\b(works|bridge|iow)\b/i.test(combined)) return make('JE_WORKS');
    if (/\b(sig|signal|s&t)\b/i.test(p) && !/\btele/i.test(p)) return make('JE_SIGNAL');
    if (/\b(tele|telecom)\b/i.test(p)) return make('JE_TELECOM');
    if (/\b(elec|electrical|trd|trs|ohe|power|ac|tl)\b/i.test(combined)) return make('JE_ELEC');
    if (/\b(mech|mechanical|c&w|carriage|wagon|diesel|workshop|fitter)\b/i.test(combined)) return make('JE_MECH');
    return make('JE_GENERIC');
  }

  // 11. Signal & Telecom Maintainers (distinct wings!)
  if (/\b(esm|signal\s*maintainer|sig\.?\s*tech|tech.*signal|signal\s*helper)\b/i.test(p)) {
    return make('TECH_SIGNAL_ESM');
  }
  if (/\b(tcm|telecom\s*maintainer|tele\.?\s*tech|tech.*telecom)\b/i.test(p)) {
    return make('TECH_TELECOM_TCM');
  }

  // 12. Technicians (sub-trade & wing-specific)
  if (/\b(tech|technician|fitter|welder|machinist|blacksmith|carpenter|painter|\bmcm\b|artisan|mechanic|electrician|wireman|maintainer)\b/i.test(p)) {
    if (/\b(trd|ohe|psi|traction\s*dist)\b/i.test(combined)) return make('TECH_ELEC_TRD');
    if (/\b(trs|loco\s*shed|elec.*loco|traction\s*roll)\b/i.test(combined)) return make('TECH_ELEC_TRS');
    if (/\b(power|ac|air\s*cond|\btl\b|train\s*lighting|general\s*elec)\b/i.test(combined)) return make('TECH_ELEC_POWER');
    if (/\b(c&w|carriage|wagon|diesel|fitter|welder|machinist|blacksmith|carpenter|painter|mech|mechanical)\b/i.test(combined)) {
      return make('TECH_MECH_CW');
    }
    if (d.includes('signal')) return make('TECH_SIGNAL_ESM');
    if (d.includes('telecom')) return make('TECH_TELECOM_TCM');
    if (d.includes('electrical')) return make('TECH_ELEC_POWER');
    if (d.includes('mechanical')) return make('TECH_MECH_CW');
    return make('TECH_GENERIC');
  }

  // 13. Ministerial Clerks / OS / Accounts / Steno
  if (/\b(clerk|jaa|os\b|office\s*superintendent|steno|typist|accounts|welfare\s*inspector|personnel|chief\s*os)\b/i.test(p)) {
    return make('CLERK_MINISTERIAL');
  }

  // 14. Level-1 Helpers / Khalasi / Peon / Group D
  if (/\b(helper|khalasi|peon|attendant|safai|hospital\s*attendant|group\s*d|asst\.?|assistant|bearer|cook)\b/i.test(p)) {
    return make('HELPER_LEVEL1');
  }

  return make('UNSPECIFIED');
}

export interface CadreCompatibilityResult {
  allowed: boolean;
  tier: 'exact_cadre' | 'merged_cadre' | 'level1_rbe99' | 'subtrade_verify' | 'blocked';
  scoreDelta: number;
  ruleRef: string;
  reason: string;
  cadreLabel: string;
}

const DEPT_SCOPED_CADRES = new Set<RailwayCadreId>([
  'TECH_GENERIC',
  'JE_GENERIC',
  'CLERK_MINISTERIAL',
]);

const TECH_CADRES = new Set<RailwayCadreId>([
  'TECH_MECH_CW',
  'TECH_ELEC_TRD',
  'TECH_ELEC_TRS',
  'TECH_ELEC_POWER',
  'TECH_SIGNAL_ESM',
  'TECH_TELECOM_TCM',
]);

const JE_CADRES = new Set<RailwayCadreId>([
  'JE_PWAY',
  'JE_WORKS',
  'JE_SIGNAL',
  'JE_TELECOM',
  'JE_MECH',
  'JE_ELEC',
]);

export function evaluatePostCadreCompatibility(
  a: { post?: string; department?: string; gradePay?: string },
  b: { post?: string; department?: string; gradePay?: string }
): CadreCompatibilityResult {
  const ca = resolvePostCadre(a.post, a.department, a.gradePay);
  const cb = resolvePostCadre(b.post, b.department, b.gradePay);
  const sameDept =
    !ca.normalizedDept ||
    !cb.normalizedDept ||
    ca.normalizedDept === cb.normalizedDept;

  // Rule A: Level-1 (GP ₹1800) cross-department relaxation (RBE 99/2018 & RBE 67/2025)
  if (ca.isLevel1 && cb.isLevel1) {
    if (ca.cadreId === cb.cadreId && ca.cadreId !== 'UNSPECIFIED') {
      return {
        allowed: true,
        tier: 'exact_cadre',
        scoreDelta: 0,
        ruleRef: 'IREM Vol-I Para 226',
        reason: `Exact Level-1 cadre match (${ca.label}).`,
        cadreLabel: ca.label,
      };
    }
    return {
      allowed: true,
      tier: 'level1_rbe99',
      scoreDelta: -8,
      ruleRef: 'RBE 99/2018 & RBE 67/2025',
      reason: `Level-1 (GP ₹1800) cross-cadre swap allowed (${ca.label} ↔ ${cb.label}) under RBE 99/2018 & 67/2025, subject to destination medical fitness & training.`,
      cadreLabel: `${ca.label} ↔ ${cb.label}`,
    };
  }

  // Rule B: Exact & Officially Merged Cadres (Level-2+)
  if (ca.cadreId === cb.cadreId && ca.cadreId !== 'UNSPECIFIED') {
    if (DEPT_SCOPED_CADRES.has(ca.cadreId) && !sameDept) {
      return {
        allowed: false,
        tier: 'blocked',
        scoreDelta: -45,
        ruleRef: 'IREM Vol-I Para 226 & RBE 08/2019',
        reason: `Different department units (${ca.normalizedDept} vs ${cb.normalizedDept}) for ${ca.label}. Level-2+ mutual transfers require the same department & seniority unit.`,
        cadreLabel: ca.label,
      };
    }

    if (ca.cadreId === 'ALP_RUNNING' && !sameDept) {
      return {
        allowed: true,
        tier: 'merged_cadre',
        scoreDelta: -2,
        ruleRef: 'IREM Vol-I Para 226 (Running Cadre)',
        reason: `Compatible Running cadre swap (${ca.label}: ${ca.normalizedDept} ↔ ${cb.normalizedDept}). Verify traction/loco competency.`,
        cadreLabel: ca.label,
      };
    }

    if (ca.cadreId === 'CCTC_COMMERCIAL') {
      return {
        allowed: true,
        tier: sameDept ? 'exact_cadre' : 'merged_cadre',
        scoreDelta: 0,
        ruleRef: 'RBE 28/2018 (Merged Commercial Cadre)',
        reason: `Officially merged Commercial cadre match (${ca.label}) under RBE 28/2018.`,
        cadreLabel: ca.label,
      };
    }

    return {
      allowed: true,
      tier: 'exact_cadre',
      scoreDelta: 0,
      ruleRef: 'IREM Vol-I Para 226 & RBE 08/2019',
      reason: `Exact corresponding cadre match (${ca.label}).`,
      cadreLabel: ca.label,
    };
  }

  // Rule C: Generic vs specific within the SAME department (or legacy unspecified post)
  if (
    sameDept &&
    ((ca.cadreId === 'TECH_GENERIC' && TECH_CADRES.has(cb.cadreId)) ||
      (cb.cadreId === 'TECH_GENERIC' && TECH_CADRES.has(ca.cadreId)))
  ) {
    return {
      allowed: true,
      tier: 'subtrade_verify',
      scoreDelta: -10,
      ruleRef: 'IREM Vol-I Para 226 (Verify Trade)',
      reason: `Same department Technician listing — confirm exact sub-trade/wing equivalence (${ca.label} ↔ ${cb.label}) with Sr. DPO.`,
      cadreLabel: ca.cadreId === 'TECH_GENERIC' ? cb.label : ca.label,
    };
  }

  if (
    sameDept &&
    ((ca.cadreId === 'JE_GENERIC' && JE_CADRES.has(cb.cadreId)) ||
      (cb.cadreId === 'JE_GENERIC' && JE_CADRES.has(ca.cadreId)))
  ) {
    return {
      allowed: true,
      tier: 'subtrade_verify',
      scoreDelta: -10,
      ruleRef: 'IREM Vol-I Para 226 (Verify Wing)',
      reason: `Same department JE/SSE listing — confirm exact wing equivalence (${ca.label} ↔ ${cb.label}) with Sr. DPO.`,
      cadreLabel: ca.cadreId === 'JE_GENERIC' ? cb.label : ca.label,
    };
  }

  if (
    sameDept &&
    ca.normalizedDept &&
    cb.normalizedDept &&
    (ca.cadreId === 'UNSPECIFIED' || cb.cadreId === 'UNSPECIFIED')
  ) {
    return {
      allowed: true,
      tier: 'subtrade_verify',
      scoreDelta: -12,
      ruleRef: 'IREM Vol-I Para 226 (Verify Post)',
      reason: `Same department (${ca.normalizedDept}), but one listing has an unspecified post — confirm exact cadre parity before applying.`,
      cadreLabel: ca.cadreId !== 'UNSPECIFIED' ? ca.label : cb.label,
    };
  }

  // Rule D: Strict block on cross-cadre Level-2+ swaps (RBE 08/2019)
  return {
    allowed: false,
    tier: 'blocked',
    scoreDelta: -45,
    ruleRef: 'IREM Vol-I Para 226 & RBE 08/2019',
    reason: `Cross-cadre swap NOT permitted for Level-2+: ${ca.label} cannot mutually swap with ${cb.label}. Both must belong to the same corresponding cadre & Pay Level.`,
    cadreLabel: `${ca.label} × ${cb.label}`,
  };
}

export const OFFICIAL_CADRE_MUTUAL_RULES: Array<{
  cadre: string;
  canSwapWith: string;
  type: 'Same Cadre Only' | 'Merged Cadre' | 'Cross-Dept Allowed';
  ref: string;
}> = [
  { cadre: 'ALP / Sr. ALP / Loco Pilot (GP ₹1900+)', canSwapWith: 'ALP / Loco Pilot of matching GP (Mech or Elec Running)', type: 'Merged Cadre', ref: 'Para 226' },
  { cadre: 'Station Master (SM / ASM / SS)', canSwapWith: 'Station Master of matching Pay Level only', type: 'Same Cadre Only', ref: 'RBE 08/2019' },
  { cadre: 'Train Manager (Goods / Mail Guard)', canSwapWith: 'Train Manager / Guard of matching Pay Level only', type: 'Same Cadre Only', ref: 'RBE 08/2019' },
  { cadre: 'CCTC / TC / TTE / CC / ECRC', canSwapWith: 'Any merged Commercial cadre post (CCTC ↔ TC ↔ TTE ↔ CC ↔ ECRC)', type: 'Merged Cadre', ref: 'RBE 28/2018' },
  { cadre: 'Technician (TRD / TRS / Power / C&W)', canSwapWith: 'Same wing & trade Technician of matching Pay Level only', type: 'Same Cadre Only', ref: 'RBE 08/2019' },
  { cadre: 'Signal (ESM) & Telecom (TCM)', canSwapWith: 'ESM ↔ ESM only; TCM ↔ TCM only (no Signal ↔ Telecom swap)', type: 'Same Cadre Only', ref: 'RBE 08/2019' },
  { cadre: 'JE / SSE (P.Way / Works / Sig / Tele / Elec / Mech)', canSwapWith: 'Same wing JE / SSE of matching Pay Level only', type: 'Same Cadre Only', ref: 'RBE 08/2019' },
  { cadre: 'RPF (Constable / HC / SI)', canSwapWith: 'RPF personnel of same rank only', type: 'Same Cadre Only', ref: 'RPF Rules' },
  { cadre: 'Nursing / Pharmacist / Lab Tech', canSwapWith: 'Exact same medical post only', type: 'Same Cadre Only', ref: 'RBE 08/2019' },
  { cadre: 'Level-1 (GP ₹1800: Trackman / Helper / Pointsman-B)', canSwapWith: 'ANY Level-1 (GP ₹1800) post across departments (subject to medical fit & training)', type: 'Cross-Dept Allowed', ref: 'RBE 99/2018 & 67/2025' },
];


