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
  { code: 'NER', name: 'North Eastern Railway', hq: 'Gorakhpur', divisions: ['Izzatnagar', 'Lucknow', 'Varanasi'] },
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
  'General Administration',
] as const;

export const DEPARTMENT_ALIASES: Record<string, string> = {
  operating: 'Operating (Traffic)',
  traffic: 'Operating (Traffic)',
  commercial: 'Commercial',
  engineering: 'Engineering (Civil)',
  civil: 'Engineering (Civil)',
  mechanical: 'Mechanical',
  electrical: 'Electrical',
  signal: 'Signal & Telecom (S&T)',
  's&t': 'Signal & Telecom (S&T)',
  telecom: 'Signal & Telecom (S&T)',
  personnel: 'Personnel',
  accounts: 'Accounts',
  stores: 'Stores',
  medical: 'Medical',
  rpf: 'Security (RPF)',
  security: 'Security (RPF)',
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
