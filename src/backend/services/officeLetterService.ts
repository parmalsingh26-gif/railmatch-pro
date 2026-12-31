import { GoogleGenAI } from '@google/genai';
import { ENV } from '../config/env';

export const OFFICE_AI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview'] as const;

export interface RailwayOrgOption {
  val: string;
  label: string;
  en: string;
  hi: string;
}

export const RAILWAY_ORG_OPTIONS: RailwayOrgOption[] = [
  { val: 'None', label: 'None (No Header)', en: '', hi: '' },
  { val: 'Manual', label: 'Manual (Custom Letterhead)', en: '', hi: '' },
  { val: 'Central Railway', label: 'Central Railway (CR)', en: 'CENTRAL RAILWAY', hi: 'मध्य रेलवे' },
  { val: 'Eastern Railway', label: 'Eastern Railway (ER)', en: 'EASTERN RAILWAY', hi: 'पूर्व रेलवे' },
  { val: 'East Central Railway', label: 'East Central Railway (ECR)', en: 'EAST CENTRAL RAILWAY', hi: 'पूर्व मध्य रेलवे' },
  { val: 'East Coast Railway', label: 'East Coast Railway (ECoR)', en: 'EAST COAST RAILWAY', hi: 'पूर्व तट रेलवे' },
  { val: 'Northern Railway', label: 'Northern Railway (NR)', en: 'NORTHERN RAILWAY', hi: 'उत्तर रेलवे' },
  { val: 'North Central Railway', label: 'North Central Railway (NCR)', en: 'NORTH CENTRAL RAILWAY', hi: 'उत्तर मध्य रेलवे' },
  { val: 'North Eastern Railway', label: 'North Eastern Railway (NER)', en: 'NORTH EASTERN RAILWAY', hi: 'पूर्वोत्तर रेलवे' },
  { val: 'Northeast Frontier Railway', label: 'Northeast Frontier Railway (NFR)', en: 'NORTHEAST FRONTIER RAILWAY', hi: 'पूर्वोत्तर सीमा रेलवे' },
  { val: 'North Western Railway', label: 'North Western Railway (NWR)', en: 'NORTH WESTERN RAILWAY', hi: 'उत्तर पश्चिम रेलवे' },
  { val: 'Southern Railway', label: 'Southern Railway (SR)', en: 'SOUTHERN RAILWAY', hi: 'दक्षिण रेलवे' },
  { val: 'South Central Railway', label: 'South Central Railway (SCR)', en: 'SOUTH CENTRAL RAILWAY', hi: 'दक्षिण मध्य रेलवे' },
  { val: 'South Eastern Railway', label: 'South Eastern Railway (SER)', en: 'SOUTH EASTERN RAILWAY', hi: 'दक्षिण पूर्व रेलवे' },
  { val: 'South East Central Railway', label: 'South East Central Railway (SECR)', en: 'SOUTH EAST CENTRAL RAILWAY', hi: 'दक्षिण पूर्व मध्य रेलवे' },
  { val: 'South Western Railway', label: 'South Western Railway (SWR)', en: 'SOUTH WESTERN RAILWAY', hi: 'दक्षिण पश्चिम रेलवे' },
  { val: 'South Coast Railway', label: 'South Coast Railway (SCoR)', en: 'SOUTH COAST RAILWAY', hi: 'दक्षिण तट रेलवे' },
  { val: 'Western Railway', label: 'Western Railway (WR)', en: 'WESTERN RAILWAY', hi: 'पश्चिम रेलवे' },
  { val: 'West Central Railway', label: 'West Central Railway (WCR)', en: 'WEST CENTRAL RAILWAY', hi: 'पश्चिम मध्य रेलवे' },
  { val: 'Metro Railway Kolkata', label: 'Metro Railway Kolkata (MRK)', en: 'METRO RAILWAY, KOLKATA', hi: 'मेट्रो रेलवे, कोलकाता' },
];

export const DOC_TYPES = [
  'Letter',
  'Memo',
  'Note',
  'Note-Sheet (DFA)',
  'Proposal',
  'Office Order',
  'Circular',
  'D.O. Letter',
] as const;

export const OFFICE_LANGUAGES = [
  'English',
  'Hindi',
  'Bilingual (Hindi + English)',
  'Hinglish',
  'Bengali',
  'Gujarati',
  'Marathi',
  'Tamil',
  'Telugu',
  'Kannada',
  'Malayalam',
  'Odia',
  'Punjabi',
  'Urdu',
  'Sanskrit',
] as const;

export interface DefaultOfficeTemplate {
  _id: string;
  title: string;
  category: string;
  docType: string;
  subject: string;
  roughPoints: string;
  isDefault: true;
}

export const DEFAULT_OFFICE_TEMPLATES: DefaultOfficeTemplate[] = [
  {
    _id: 'sys-cl-leave',
    title: 'Casual Leave (CL) Application',
    category: 'Leave',
    docType: 'Letter',
    subject: 'Application for grant of 02 days Casual Leave (CL)',
    roughPoints:
      'Need 02 days Casual Leave due to urgent domestic/family work. Headquarter leaving permission if required. Work arrangement informed to shift in-charge.',
    isDefault: true,
  },
  {
    _id: 'sys-sick-lap',
    title: 'Sick Leave / LAP Application',
    category: 'Leave',
    docType: 'Letter',
    subject: 'Request for grant of Sick Leave / Leave on Average Pay (LAP)',
    roughPoints:
      'Suffering from viral fever and under treatment of Railway Hospital / authorized doctor. Advised complete rest for 04 days. Medical certificate attached / to be submitted on resuming duty.',
    isDefault: true,
  },
  {
    _id: 'sys-mutual-fwd',
    title: 'Mutual Transfer Forwarding Note',
    category: 'Transfer',
    docType: 'Note',
    subject: 'Forwarding of Inter-Railway / Inter-Division Mutual Transfer Application (IREM Para 226)',
    roughPoints:
      'Employee submitted joint Annexure-A mutual transfer application on HRMS with counterpart employee of same cadre, grade pay and roster category. Verified service particulars, D&AR/Vigilance clearance pending/nil, recommended for forwarding to DRM(P) / Sr. DPO for NOC.',
    isDefault: true,
  },
  {
    _id: 'sys-own-transfer',
    title: 'Inter-Division Transfer Request',
    category: 'Transfer',
    docType: 'Letter',
    subject: 'Request for Own-Request Transfer on Spouse / Family Ground',
    roughPoints:
      'Working at current station for more than 3 years. Spouse employed / elderly parents residing in target division requiring regular care. Ready to accept bottom seniority under IREM Vol-I Para 226 and 310.',
    isDefault: true,
  },
  {
    _id: 'sys-quarter-repair',
    title: 'Railway Quarter Repair Request',
    category: 'Works/Stores',
    docType: 'Letter',
    subject: 'Request for urgent civil/electrical maintenance repair of Railway Quarter',
    roughPoints:
      'Allotted railway quarter requires urgent repair: roof water seepage in living room, damaged bathroom door lock, defective ceiling fan regulator and leaking main water pipeline. Requesting SSE(Works) / SSE(Elect.) inspection and rectification.',
    isDefault: true,
  },
  {
    _id: 'sys-duty-pass',
    title: 'Duty Pass / PTO Application',
    category: 'Establishment',
    docType: 'Letter',
    subject: 'Request for issuance of First/Second Class Duty Pass / Privilege Pass',
    roughPoints:
      'Scheduled for official tour / medical examination / training programme at divisional HQ. Requesting issuance of Return Duty Pass / authority under extant Railway Servants Pass Rules with family details verified in HRMS.',
    isDefault: true,
  },
  {
    _id: 'sys-relief-memo',
    title: 'Staff Relief / Joining Office Memo',
    category: 'Establishment',
    docType: 'Memo',
    subject: 'Relief and Reporting of Staff on Transfer / Deputation',
    roughPoints:
      'In pursuance of competent authority office order, employee is spared from present unit with direction to report to receiving unit immediately. Handed over railway stores, identity card and tools as nil/verified.',
    isDefault: true,
  },
  {
    _id: 'sys-indent-proposal',
    title: 'Safety / Stores Material Indent Proposal',
    category: 'Works/Stores',
    docType: 'Proposal',
    subject: 'Proposal for procurement / replenishment of safety and maintenance items',
    roughPoints:
      'Background: Critical depletion of safety torches, insulated gloves, reflective jackets and measuring tools in depot stock. Justification: Essential for safe night patrolling and uninterrupted train operation. Financial Implication: Estimated cost within divisional powers under relevant allocation head.',
    isDefault: true,
  },
  {
    _id: 'sys-facility-complaint',
    title: 'Official Facility / Canteen Complaint',
    category: 'Grievance',
    docType: 'Letter',
    subject: 'Representation regarding drinking water and sanitation facilities at workplace',
    roughPoints:
      'Employees facing hardship due to non-functional RO water cooler and poor cleanliness in staff rest room / canteen area. Requesting immediate inspection and remedial action by concerned supervisor.',
    isDefault: true,
  },
  {
    _id: 'sys-show-cause-reply',
    title: 'Show-Cause / SF-11 Explanation Reply',
    category: 'Discipline',
    docType: 'Letter',
    subject: 'Submission of factual explanation in compliance with official memorandum / SF-11',
    roughPoints:
      'Acknowledge receipt of memo. Explain factual circumstances respectfully without confrontation, highlight prior clean service record, steps taken to prevent recurrence, and request kind consideration to drop further action.',
    isDefault: true,
  },
  {
    _id: 'sys-ccl-leave',
    title: 'Child Care Leave (CCL) Application',
    category: 'Leave',
    docType: 'Letter',
    subject: 'Application for grant of Child Care Leave (CCL) under RS (Leave) Rules',
    roughPoints:
      'Requesting Child Care Leave for child board examinations / medical care. Mention child name, date of birth, age below 18 years, balance CCL days available in HRMS, and headquarter leaving permission if needed.',
    isDefault: true,
  },
  {
    _id: 'sys-paternity-lhap',
    title: 'Paternity Leave / LHAP Application',
    category: 'Leave',
    docType: 'Letter',
    subject: 'Application for grant of 15 days Paternity Leave / Commuted Leave (LHAP)',
    roughPoints:
      'Applying for 15 days Paternity Leave / LHAP as per Railway Services (Leave) Rules. Attach hospital discharge / medical certificate copy. Duty handover intimated to supervisor.',
    isDefault: true,
  },
  {
    _id: 'sys-noc-reminder',
    title: 'Mutual Transfer NOC Reminder',
    category: 'Transfer',
    docType: 'Letter',
    subject: 'Reminder regarding issuance of NOC for Mutual Transfer request on HRMS',
    roughPoints:
      'Refer to earlier HRMS application ID and forwarding letter. Both counterpart employees have completed verification. Respectfully request early issuance of NOC / acceptance from receiving division.',
    isDefault: true,
  },
  {
    _id: 'sys-macp-pay',
    title: 'Pay Fixation / MACP Representation',
    category: 'Establishment',
    docType: 'Letter',
    subject: 'Representation for grant of MACP upgradation / anomaly in Pay Fixation',
    roughPoints:
      'Completed requisite 10/20/30 years qualifying regular service with satisfactory APAR grading and no pending D&AR/Vigilance case. Request verification of service book and issuance of MACP / revised pay fixation memo.',
    isDefault: true,
  },
  {
    _id: 'sys-seniority-appeal',
    title: 'Seniority List / Promotion Appeal',
    category: 'Establishment',
    docType: 'Letter',
    subject: 'Representation regarding correction in Provisional Seniority List',
    roughPoints:
      'Cite provisional seniority list number and date. Point out factual discrepancy in date of appointment / grade entry / panel serial number with supporting documentary proofs attached, requesting necessary correction.',
    isDefault: true,
  },
  {
    _id: 'sys-retirement-note',
    title: 'Retirement Settlement / Service Note',
    category: 'Establishment',
    docType: 'Note',
    subject: 'Processing of Retirement Settlement Dues and Service Book Verification',
    roughPoints:
      'Employee due to retire on superannuation shortly. Verify qualifying service, leave encashment balance, quarter vacation status, store clearance, and no-demand certificates from concerned sections for timely PPO issuance.',
    isDefault: true,
  },
  {
    _id: 'sys-quarter-allotment',
    title: 'Railway Quarter Allotment Application',
    category: 'Works/Stores',
    docType: 'Letter',
    subject: 'Application for allotment of eligible Type-II / Type-III Railway Quarter',
    roughPoints:
      'Currently residing in rented accommodation far from duty point causing difficulty during emergency calls. Eligible for Type-II/III quarter as per Pay Level. Requesting inclusion in priority waiting list / allotment.',
    isDefault: true,
  },
  {
    _id: 'sys-material-condemn',
    title: 'Unserviceable Material Condemnation Note',
    category: 'Works/Stores',
    docType: 'Note-Sheet (DFA)',
    subject: 'Proposal for survey and condemnation of unserviceable tools & depot stores',
    roughPoints:
      'List of worn-out / beyond-economical-repair (BER) equipment occupying depot space. Mention year of purchase, codal life expired, and book value. Request constitution of Survey Committee and approval of condemnation note.',
    isDefault: true,
  },
  {
    _id: 'sys-sf5-helper',
    title: 'SF-5 Defence Helper Request',
    category: 'Discipline',
    docType: 'Letter',
    subject: 'Request for permission to nominate Defence Helper (ARE) in SF-5 Inquiry',
    roughPoints:
      'Reference charge memorandum (SF-5) number and date. Under Rule 9(13) of RS (D&A) Rules 1968, request permission to nominate named serving/retired railway servant as Defence Helper. Consent letter enclosed.',
    isDefault: true,
  },
  {
    _id: 'sys-fact-finding',
    title: 'Fact-Finding Inquiry Office Note',
    category: 'Discipline',
    docType: 'Note',
    subject: 'Fact-finding report regarding operational irregularity / equipment failure',
    roughPoints:
      'Chronology of incident, statements recorded from on-duty staff, root cause identified, immediate corrective measures taken for safety compliance, and recommendations for supervisory review.',
    isDefault: true,
  },
  {
    _id: 'sys-office-order',
    title: 'Standard Establishment Office Order',
    category: 'Office Admin',
    docType: 'Office Order',
    subject: 'Posting / Transfer / Work Distribution of Staff',
    roughPoints:
      'In pursuance of competent authority approval, following staff arrangements are ordered with immediate effect. Concerned supervisors to ensure smooth handing/taking over and update HRMS charge assumption.',
    isDefault: true,
  },
  {
    _id: 'sys-office-circular',
    title: 'Departmental Safety / Admin Circular',
    category: 'Office Admin',
    docType: 'Circular',
    subject: 'Guidelines for strict compliance during monsoon / festive / special drive',
    roughPoints:
      'All field supervisors and staff are advised to adhere strictly to extant safety precautions, inspect equipment before duty, maintain shift log registers accurately, and report abnormalities immediately to Control.',
    isDefault: true,
  },
  {
    _id: 'sys-do-letter',
    title: 'D.O. Letter to DRM / Branch Officer',
    category: 'Office Admin',
    docType: 'D.O. Letter',
    subject: 'Personal attention requested for urgent staff / depot infrastructure requirement',
    roughPoints:
      'Highlight pressing operational bottleneck affecting punctuality or staff welfare, actions already initiated at unit level, and request personal intervention for early sanction/resolution.',
    isDefault: true,
  },
  {
    _id: 'sys-notesheet-dfa',
    title: 'Note-Sheet (DFA) for Competent Approval',
    category: 'Office Admin',
    docType: 'Note-Sheet (DFA)',
    subject: 'Submission of proposal and Draft For Approval (DFA) for kind sanction',
    roughPoints:
      'Background of the case received vide reference letter. Applicable Railway Board / IREM rule position examined. Financial / manpower implication assessed. Draft letter placed alongside for kind perusal and approval of competent authority.',
    isDefault: true,
  },
];

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ol',
  'ul',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'td',
  'th',
  'span',
  'div',
]);

const ALLOWED_STYLE_PROPS: Record<string, RegExp> = {
  'text-align': /^(?:left|right|center|justify)$/i,
  'text-indent': /^\d+(?:\.\d+)?(?:px|pt|em|rem|mm|%)$/i,
  'font-size': /^\d+(?:\.\d+)?(?:px|pt|em|rem|%)$/i,
  'font-weight': /^(?:\d{3}|bold|normal)$/i,
  'font-style': /^(?:italic|normal)$/i,
  'text-decoration': /^(?:underline|none)$/i,
  color: /^(?:#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|[a-z]+)$/i,
  'background-color': /^(?:#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|transparent)$/i,
  border: /^[\w\s#().,%-]{1,60}$/i,
  'border-collapse': /^(?:collapse|separate)$/i,
  padding: /^[\d.\s]+(?:px|pt|em|rem|mm|%)?$/i,
  'margin-top': /^\d+(?:\.\d+)?(?:px|pt|em|rem|mm|%)$/i,
  'margin-bottom': /^\d+(?:\.\d+)?(?:px|pt|em|rem|mm|%)$/i,
  width: /^\d+(?:\.\d+)?(?:px|pt|em|rem|mm|%)$/i,
};

function sanitizeStyleAttribute(rawStyle: string): string {
  const parts = rawStyle.split(';');
  const safe: string[] = [];
  for (const part of parts) {
    const idx = part.indexOf(':');
    if (idx === -1) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    const rule = ALLOWED_STYLE_PROPS[prop];
    if (!rule) continue;
    if (/url\s*\(|expression\s*\(|javascript:|behavior:/i.test(val)) continue;
    if (rule.test(val)) {
      safe.push(`${prop}: ${val}`);
    }
  }
  return safe.join('; ');
}

export function sanitizePublicLetterText(text: string): string {
  return String(text || '')
    .replace(/\b(?:gemini(?:[\s-]*[\d.a-z-]+)*(?:\s+(?:flash|pro|lite|ultra|preview))?|google\s+ai|large\s+language\s+model|llm|mongodb|mongoose|jwt|bcrypt)\b/gi, 'IRMutual')
    .trim();
}

export function sanitizeLetterHtml(html: string): string {
  let out = String(html || '')
    .replace(/```html/gi, '')
    .replace(/```/g, '')
    // Remove dangerous container elements completely with their inner content
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|textarea|select|button)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|meta|link|base|input|img)[^>]*\/?>/gi, '');

  // Strip comments
  out = out.replace(/<!--[\s\S]*?-->/g, '');

  // Rebuild tags strictly against allowlist
  out = out.replace(/<\s*(\/?)\s*([a-zA-Z0-9]+)([^>]*)>/g, (_full, slash: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (slash) {
      return tag === 'br' ? '' : `</${tag}>`;
    }
    if (tag === 'br') return '<br>';

    const keptAttrs: string[] = [];
    // Extract style attribute safely
    const styleMatch = rawAttrs.match(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (styleMatch) {
      const cleanedStyle = sanitizeStyleAttribute(styleMatch[1] ?? styleMatch[2] ?? styleMatch[3] ?? '');
      if (cleanedStyle) keptAttrs.push(`style="${cleanedStyle}"`);
    }
    // Keep simple numeric border on table tags only
    if (tag === 'table') {
      const borderMatch = rawAttrs.match(/\bborder\s*=\s*(?:"(\d+)"|'(\d+)'|(\d+))/i);
      if (borderMatch) keptAttrs.push(`border="${borderMatch[1] || borderMatch[2] || borderMatch[3]}"`);
    }
    return keptAttrs.length ? `<${tag} ${keptAttrs.join(' ')}>` : `<${tag}>`;
  });

  // Remove stray javascript:/vbscript:/data: protocol references if left as plain attributes
  out = out.replace(/\b(?:on[a-z]+\s*=|javascript:|vbscript:)/gi, '');

  // Collapse excessive empty paragraphs / double brs
  out = out
    .replace(/<p>\s*(?:&nbsp;|\s|<br\s*\/?>)*\s*<\/p>/gi, '')
    .replace(/(<br\s*\/?>\s*){3,}/gi, '<br><br>')
    .trim();

  return out || '<p><br></p>';
}

function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateIn(dateInput?: string): string {
  if (dateInput && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [y, m, d] = dateInput.trim().split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(dt.getTime())) {
    const now = new Date();
    return now.toLocaleDateString('en-IN');
  }
  return dt.toLocaleDateString('en-IN');
}

async function callOfficeGemini(promptText: string, parts?: any[], timeoutMs = 28000): Promise<string | null> {
  if (!ENV.GEMINI_API_KEY) return null;
  const ai = new GoogleGenAI({ apiKey: ENV.GEMINI_API_KEY });

  for (const model of OFFICE_AI_MODELS) {
    let attempts = 0;
    const maxAttempts = 2;
    while (attempts < maxAttempts) {
      let timer: NodeJS.Timeout | undefined;
      try {
        const contents = parts && parts.length > 0 ? [{ role: 'user', parts }] : promptText;
        const result = await Promise.race([
          ai.models.generateContent({ model, contents }),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
          }),
        ]);
        const text = result?.text?.trim();
        if (text) return text;
        break;
      } catch (err: any) {
        attempts++;
        const msg = String(err?.message || '');
        const retryable = /429|503|quota|rate|overload|timeout/i.test(msg);
        if (retryable && attempts < maxAttempts) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        break;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  }
  return null;
}

export interface DraftLetterInput {
  senderName?: string;
  designation?: string;
  receiverName?: string;
  receiverAddress?: string;
  subject?: string;
  reference?: string;
  roughPoints: string;
  userDate?: string;
  docType?: string;
  customDocType?: string;
  manualLetterNo?: string;
  language?: string;
  tone?: string;
  orgType?: string;
  customHeader?: string;
}

const SCRIPT_REGEX_BY_LANG: Record<string, RegExp> = {
  Hindi: /[\u0900-\u097F]/g,
  Marathi: /[\u0900-\u097F]/g,
  Sanskrit: /[\u0900-\u097F]/g,
  'Bilingual (Hindi + English)': /[\u0900-\u097F]/g,
  Gujarati: /[\u0A80-\u0AFF]/g,
  Bengali: /[\u0980-\u09FF]/g,
  Tamil: /[\u0B80-\u0BFF]/g,
  Telugu: /[\u0C00-\u0C7F]/g,
  Kannada: /[\u0C80-\u0CFF]/g,
  Malayalam: /[\u0D00-\u0D7F]/g,
  Punjabi: /[\u0A00-\u0A7F]/g,
  Odia: /[\u0B00-\u0B7F]/g,
  Urdu: /[\u0600-\u06FF]/g,
};

function matchesTargetScript(html: string, langLabel: string): boolean {
  const re = SCRIPT_REGEX_BY_LANG[langLabel];
  if (!re) return true;
  const plain = String(html || '').replace(/<[^>]+>/g, '');
  const matches = plain.match(re);
  return Boolean(matches && matches.length >= 8);
}

function buildDeterministicDraftHtml(input: DraftLetterInput): string {
  const docType = (input.customDocType || input.docType || 'Letter').trim();
  const langLabel = String(input.language || 'English').trim();
  const isHindi = langLabel === 'Hindi';
  const isBilingual = langLabel === 'Bilingual (Hindi + English)';
  const isNoteSheet = /note-?sheet|dfa/i.test(docType);
  const isMemoOrNote = /^(memo|note|office order|circular)$/i.test(docType);
  const lines: string[] = [];

  const rawParas = String(input.roughPoints || '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (isNoteSheet) {
    lines.push(
      isHindi
        ? '<p style="text-align: center;"><b><u>कार्यालय टिप्पणी शीट</u></b></p>'
        : isBilingual
          ? '<p style="text-align: center;"><b><u>टिप्पणी शीट (OFFICE NOTE-SHEET)</u></b></p>'
          : '<p style="text-align: center;"><b><u>OFFICE NOTE-SHEET</u></b></p>'
    );
    if (input.subject?.trim()) {
      lines.push(`<p><b>${isHindi ? 'विषय:' : isBilingual ? 'विषय / Sub:' : 'Sub:'}</b> ${escapeHtml(input.subject.trim())}</p>`);
    }
    if (input.reference?.trim()) {
      lines.push(`<p><b>${isHindi ? 'संदर्भ:' : isBilingual ? 'संदर्भ / Ref:' : 'Ref:'}</b> ${escapeHtml(input.reference.trim())}</p>`);
    }
    let idx = 1;
    for (const para of rawParas) {
      lines.push(`<p>${idx}. ${escapeHtml(para)}</p>`);
      idx++;
    }
    lines.push(
      isHindi
        ? `<p>${idx}. उपर्युक्त तथ्यों एवं प्रचलित नियमों के आलोक में, संलग्न अनुमोदनार्थ मसौदे (DFA) के अवलोकन एवं अनुमोदन हेतु प्रस्तुत।</p>`
        : `<p>${idx}. In view of the facts and extant rules stated above, the case is submitted for kind perusal and approval of the Draft For Approval (DFA) placed alongside.</p>`
    );
    return sanitizeLetterHtml(lines.join('\n'));
  }

  if (isMemoOrNote) {
    const titleHi = /memo/i.test(docType)
      ? 'कार्यालय ज्ञापन'
      : /order/i.test(docType)
        ? 'कार्यालय आदेश'
        : /circular/i.test(docType)
          ? 'परिपत्र'
          : 'कार्यालय टिप्पणी';
    lines.push(
      isHindi
        ? `<p style="text-align: center;"><b>${titleHi}</b></p>`
        : isBilingual
          ? `<p style="text-align: center;"><b>${titleHi} / ${escapeHtml(docType.toUpperCase())}</b></p>`
          : `<p style="text-align: center;"><b>${escapeHtml(docType.toUpperCase())}</b></p>`
    );
  } else {
    lines.push(isHindi ? '<p>सेवा में,</p>' : isBilingual ? '<p>सेवा में / To,</p>' : '<p>To,</p>');
    const rec = [input.receiverName, input.receiverAddress].filter(Boolean).map((s) => escapeHtml(String(s).trim())).join('<br>');
    if (rec) lines.push(`<p>${rec}</p>`);
  }

  if (input.subject?.trim()) {
    lines.push(`<p><b>${isHindi ? 'विषय:' : isBilingual ? 'विषय / Sub:' : 'Sub:'}</b> ${escapeHtml(input.subject.trim())}</p>`);
  }
  if (input.reference?.trim()) {
    lines.push(`<p><b>${isHindi ? 'संदर्भ:' : isBilingual ? 'संदर्भ / Ref:' : 'Ref:'}</b> ${escapeHtml(input.reference.trim())}</p>`);
  }

  if (!isMemoOrNote) {
    lines.push(
      isHindi
        ? '<p>महोदय,</p><p style="text-indent: 40px;">उपर्युक्त विषय के संदर्भ में सादर निवेदन है कि नीचे उल्लिखित विवरण के अनुसार आवश्यक कार्रवाई एवं अनुमोदन प्रदान करने की कृपा करें।</p>'
        : isBilingual
          ? '<p>महोदय / Sir/Madam,</p><p style="text-indent: 40px;">उपर्युक्त विषय के संदर्भ में सादर निवेदन है। / With reference to the subject cited above, it is respectfully submitted as below.</p>'
          : '<p style="text-indent: 40px;">With reference to the subject cited above, it is respectfully submitted for kind consideration and necessary action as detailed below.</p>'
    );
  } else {
    lines.push(
      isHindi
        ? '<p style="text-indent: 40px;">उपर्युक्त विषय के संबंध में सभी संबंधितों के सूचनार्थ एवं आवश्यक अनुपालनार्थ यह सूचित किया जाता है।</p>'
        : '<p style="text-indent: 40px;">It is brought to the notice of all concerned for information and necessary compliance regarding the subject cited above.</p>'
    );
  }

  for (const para of rawParas) {
    lines.push(`<p style="text-indent: 40px;">${escapeHtml(para)}</p>`);
  }

  if (/^proposal$/i.test(docType)) {
    lines.push(isHindi ? '<p>सक्षम प्राधिकारी के अनुमोदनार्थ प्रस्तुत।</p>' : '<p>Submitted for kind approval of the competent authority.</p>');
  } else if (!isMemoOrNote) {
    lines.push(
      isHindi
        ? '<p style="text-indent: 40px;">अतः आपसे विनम्र अनुरोध है कि उपर्युक्त प्रकरण पर सहानुभूतिपूर्वक विचार कर आवश्यक आदेश प्रदान करने की कृपा करें।</p><p>सधन्यवाद,</p><p>भवदीय,</p>'
        : '<p style="text-indent: 40px;">It is therefore requested that the matter may kindly be considered favorably in accordance with extant rules.</p><p>Thanking you,</p><p>Yours faithfully,</p>'
    );
  }

  return sanitizeLetterHtml(lines.join('\n'));
}

export async function draftOfficeLetterWithAI(input: DraftLetterInput): Promise<{
  html: string;
  letterNo: string;
  letterDate: string;
  usedFallback: boolean;
}> {
  const formattedDate = formatDateIn(input.userDate);
  const finalLetterNo = String(input.manualLetterNo || '').trim();
  const customType = String(input.customDocType || '').trim();
  const docType = String(input.docType || 'Letter').trim();
  const langLabel = String(input.language || 'English').trim();
  const toneLabel = String(input.tone || 'Professional').trim();

  let formatGuide = '';
  let promptText = '';

  if (customType) {
    promptText = `
You are an expert official & formal document writer in India.
Draft a document strictly in the format and tone of a "${customType}".
Tone preference: ${toneLabel}. Language: ${langLabel}.
- If it is "News" or "News Report", use a clear <b> headline and factual journalist paragraphs.
- If it is "Police FIR", use formal legal sections (Complainant, Accused, Facts, Relief Requested).
- If it is "Press Release", include headline, dateline, and factual body.
- Otherwise follow the exact real-world conventions of "${customType}".

OUTPUT RULES (MANDATORY):
1. Return ONLY clean HTML using <p>, <b>, <i>, <u>, <br>, <ul>, <ol>, <li>, <table>. Do NOT use markdown or **bold**.
2. Do NOT include Letter No, Date, or From letterhead at the top (the system renders those automatically).
3. Do NOT include the Sender's Name or Designation at the bottom (the system renders the signature block automatically).
4. Keep spacing tight with no empty <p></p> tags.

INPUT:
- TO: ${input.receiverName || 'N/A'}, ${input.receiverAddress || ''}
- SUBJECT: ${input.subject || 'N/A'}
- REFERENCE: ${input.reference || 'N/A'}
- POINTS / CONTENT: ${input.roughPoints}
`;
  } else {
    if (/note-?sheet|dfa/i.test(docType)) {
      formatGuide = `
- AUTHENTIC INDIAN RAILWAYS NOTE-SHEET (टिप्पणी शीट / DFA):
- TITLE: Center align <p style="text-align: center;"><b><u>OFFICE NOTE-SHEET</u></b></p> (or <b><u>टिप्पणी शीट (OFFICE NOTE-SHEET)</u></b> if Hindi/Bilingual).
- NO SALUTATION ("To," / "Dear Sir" forbidden). Start directly with "<b>Sub:</b>" and "<b>Ref:</b>" (if provided).
- NUMBERED PARAGRAPHS: Format as crisp sequentially numbered office noting paragraphs (1., 2., 3., 4.) covering:
  1. <b>Background / Facts:</b> concise factual context.
  2. <b>Rule Position:</b> relevant extant rules / Railway Board / IREM reference mentioned in input (never invent fake circular numbers).
  3. <b>Proposal / Financial Implication:</b> exact action sought.
  4. Closing para: "Submitted for kind perusal and approval of the Draft For Approval (DFA) placed alongside." (or official Hindi equivalent "कृपया अवलोकनार्थ एवं संलग्न अनुमोदनार्थ मसौदे (DFA) के अनुमोदनार्थ प्रस्तुत।").`;
    } else if (docType === 'Memo' || docType === 'Note') {
      formatGuide = `
- TITLE: Center align a Title "${docType.toUpperCase()}" using <p style="text-align: center;"><b>${docType.toUpperCase()}</b></p>.
- NO SALUTATION: Do NOT use 'To,' or 'Dear Sir'. Start directly with "<b>Sub:</b>".
- NO SIGN-OFF: Do NOT use 'Yours faithfully'. Stop naturally after the official directive/information (e.g. "...for strict compliance." or "...for kind information.").
- STYLE: Narrative paragraph style ("The undersigned is directed to convey..." / "It is brought to the notice of...").`;
    } else if (docType === 'Proposal') {
      formatGuide = `
- TITLE: Center align <p style="text-align: center;"><b>PROPOSAL</b></p>.
- NO SALUTATION: Start directly with "<b>Sub:</b>".
- STRUCTURE: Present clear descriptive sections with bold headings: <b>1. Background</b>, <b>2. Justification</b>, <b>3. Financial Implications</b>.
- CLOSING: End with "Submitted for kind approval of the competent authority."`;
    } else if (docType === 'Office Order' || docType === 'Circular') {
      formatGuide = `
- TITLE: Center align <p style="text-align: center;"><b>${docType.toUpperCase()}</b></p>.
- NO SALUTATION: Start directly with "<b>Sub:</b>" and optional "<b>Ref:</b>".
- STYLE: Authoritative, crisp Indian Railways establishment style ("In pursuance of...", "The competent authority has approved...").`;
    } else if (docType === 'D.O. Letter') {
      formatGuide = `
- STRUCTURE: Demi-Official (D.O.) style: warm yet authoritative opening ("My dear ..." or "Dear Shri ..."), concise first-person narrative ("I would like to bring to your personal attention..."), and polite closing ("With warm regards," / "Yours sincerely,").`;
    } else {
      formatGuide = `
- STRUCTURE:
  1. "To," (left aligned)
  2. Receiver Name & Address (next lines)
  3. "<b>Sub:</b> ..." (left aligned, no indent)
  4. "<b>Ref:</b> ..." (left aligned, if reference provided)
  5. Body paragraphs (justified, indented with <p style="text-indent: 40px;">)
  6. Closing line ("Thanking you," / "Yours faithfully,").
- NO PARAGRAPH NUMBERING on regular prose paragraphs.
- Expand brief rough points into polite, crisp, authentic Indian Railways official wording ("competent authority", "extant rules", "for kind consideration and necessary action").`;
    }

    const languageRule =
      langLabel === 'Bilingual (Hindi + English)'
        ? 'Write the document cleanly in OFFICIAL RAJBASHA BILINGUAL format: Title, Subject, and EVERY key paragraph in crisp Hindi (Devanagari) immediately followed by its faithful official English translation.'
        : langLabel !== 'English' && langLabel !== 'Hinglish'
          ? `MANDATORY LANGUAGE RULE: Write 100% of the document STRICTLY in ${langLabel} native script (including Title, Salutation, Subject label, Reference label, Receiver address, ALL body paragraphs, and Closing). Translate ALL English rough points, subjects, and boilerplate into authentic official ${langLabel}. ZERO English sentences allowed!`
          : `Write the ENTIRE document strictly in ${langLabel}.`;

    promptText = `
ACT AS: Senior Government Officer (Indian Railways / Central Govt. Drafting Style).
TASK: Draft a strictly formal ${docType} in clean HTML.
TONE: ${toneLabel}.
LANGUAGE: ${languageRule}

INPUT DATA (translate any English fields into ${langLabel} if ${langLabel} is not English):
- TO: ${input.receiverName || 'The Concerned Authority'}, ${input.receiverAddress || ''}
- SUBJECT: ${input.subject || ''}
- REFERENCE: ${input.reference || 'N/A'}
- ROUGH POINTS: ${input.roughPoints}

CRITICAL OUTPUT RULES:
1. Do NOT write Letter No., Date, Organization Header, or 'From:' at the top (the A4 studio adds these automatically).
2. Do NOT write Sender Name or Designation at the bottom (the signature block is rendered separately).
3. Do NOT use Markdown (no **, no #, no \`\`\`). Use ONLY HTML: <p>, <b>, <i>, <u>, <br>, <ul>, <ol>, <li>, <table>.
4. No empty <p></p> tags and no double <br><br> tags. Keep layout compact and ready to print on A4.
5. Never number narrative paragraphs sequentially (1., 2., 3.). Use numbered lists ONLY when enumerating distinct items (e.g., list of repairs, materials, staff names), and expand each item clearly.
6. Never mention AI, models, or software tools.

SPECIFIC FORMAT GUIDE (adapt ALL labels/salutations/closings into ${langLabel}):
${formatGuide}
`;
  }

  let aiRaw = await callOfficeGemini(promptText);
  if (!aiRaw) {
    return {
      html: buildDeterministicDraftHtml(input),
      letterNo: finalLetterNo,
      letterDate: formattedDate,
      usedFallback: true,
    };
  }

  let cleaned = sanitizeLetterHtml(sanitizePublicLetterText(aiRaw));

  // If user requested a non-Latin Indian script (Hindi, Marathi, Gujarati, Bengali, Tamil, Urdu, etc.)
  // and the first output returned English/Latin text, run a corrective native-script conversion pass.
  if (!matchesTargetScript(cleaned, langLabel)) {
    const fixPrompt = `Translate 100% of the following official government document HTML STRICTLY into formal ${langLabel} using its NATIVE script (zero English sentences allowed). Preserve HTML tags (<p>, <b>, <i>, <u>, <br>, <ul>, <ol>, <li>, <table>), numbers, names, and dates. Return ONLY clean HTML:\n\n${cleaned}`;
    const retryRaw = await callOfficeGemini(fixPrompt);
    if (retryRaw) {
      cleaned = sanitizeLetterHtml(sanitizePublicLetterText(retryRaw));
    }
  }

  return {
    html: cleaned,
    letterNo: finalLetterNo,
    letterDate: formattedDate,
    usedFallback: false,
  };
}

export type RefineAction =
  | 'formal'
  | 'concise'
  | 'expand'
  | 'polite'
  | 'strict'
  | 'to-hindi'
  | 'to-english'
  | 'translate'
  | 'custom';

export async function refineOfficeLetterWithAI(params: {
  html: string;
  action: RefineAction;
  customInstruction?: string;
  language?: string;
}): Promise<{ html: string; usedFallback: boolean }> {
  const cleanInput = sanitizeLetterHtml(params.html);
  const targetLang = params.language?.trim() || 'Hindi';
  const instructionMap: Record<RefineAction, string> = {
    formal: 'Rewrite in sharper, more authoritative Indian Railways / Central Govt official language while preserving every fact, number, name, and date.',
    concise: 'Make the letter crisp, tighter, and single-page friendly without losing any key facts, dates, or requests.',
    expand: 'Expand with appropriate formal official context, justification, and polite government phrasing while keeping every original fact accurate.',
    polite: 'Adjust the tone to be highly respectful, courteous, and diplomatic while remaining formal.',
    strict: 'Adjust the tone to be firm, directive, and compliant-oriented as issued by a senior supervisory authority.',
    'to-hindi': 'Translate 100% accurately into formal Official Rajbhasha Hindi (Devanagari script) using authentic Indian Railways administrative vocabulary (e.g., कार्यालय आदेश, ज्ञापन, परिपत्र, पृष्ठांकन, यथोपरि, सक्षम प्राधिकारी, कृपया अवलोकनार्थ एवं अनुमोदनार्थ प्रस्तुत). Zero English sentences allowed. Preserve structure, names, letter numbers, and HTML tags.',
    'to-english': 'Translate 100% accurately into crisp Official Indian Government English, preserving structure, names, letter numbers, and HTML tags.',
    translate:
      targetLang === 'Bilingual (Hindi + English)'
        ? 'Convert into OFFICIAL RAJBASHA BILINGUAL format: Title, Subject, and EVERY paragraph in crisp Hindi (Devanagari) followed immediately by faithful official English. Preserve HTML tags.'
        : `Translate 100% of this official government document STRICTLY into formal ${targetLang} using its NATIVE script (zero English sentences if ${targetLang} is non-English). Preserve HTML tags, names, numbers, and dates.`,
    custom: params.customInstruction?.trim() || 'Improve grammar, clarity, and official tone.',
  };

  const task = instructionMap[params.action] || instructionMap.formal;
  const prompt = `
You are an expert Indian Railways Official Letter Editor.
TASK: ${task}
${params.language ? `Target language: ${params.language}.` : ''}

RULES:
1. Return ONLY clean HTML (<p>, <b>, <i>, <u>, <br>, <ul>, <ol>, <li>, <table>). No markdown, no code fences, no commentary.
2. Preserve factual accuracy — do NOT invent names, dates, or letter numbers.
3. Do NOT add top letterhead/Letter No./Date or bottom signature name/designation.

CURRENT LETTER HTML:
${cleanInput}
`;

  const aiRaw = await callOfficeGemini(prompt);
  if (!aiRaw) {
    return { html: cleanInput, usedFallback: true };
  }
  let cleaned = sanitizeLetterHtml(sanitizePublicLetterText(aiRaw));

  const checkLang =
    params.action === 'to-hindi' ? 'Hindi' : params.action === 'translate' ? targetLang : '';
  if (checkLang && !matchesTargetScript(cleaned, checkLang)) {
    const fixRaw = await callOfficeGemini(
      `Convert this HTML strictly into ${checkLang} native script with zero English sentences. Return ONLY clean HTML:\n\n${cleaned}`
    );
    if (fixRaw) {
      cleaned = sanitizeLetterHtml(sanitizePublicLetterText(fixRaw));
    }
  }

  return {
    html: cleaned,
    usedFallback: false,
  };
}

export interface ScanLetterResult {
  extractedText: string;
  detectedSender: string;
  detectedReceiver: string;
  detectedSubject: string;
  detectedLetterNo: string;
  detectedDate: string;
  summary: string;
  usedFallback: boolean;
}

export async function scanOfficeDocumentWithAI(buffer: Buffer, mimeType: string): Promise<ScanLetterResult> {
  const safeMime = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mimeType)
    ? mimeType
    : 'image/jpeg';

  const prompt = `
Read this scanned Indian Railways / official government document accurately (supporting English, Hindi Devanagari, and handwritten notes).
Return strictly a valid JSON object (NO markdown code fences) with these exact string keys:
{
  "extractedText": "complete faithful transcription of the document body",
  "detectedSender": "sender name/office if visible, else empty string",
  "detectedReceiver": "addressee/recipient if visible, else empty string",
  "detectedSubject": "subject line if visible, else empty string",
  "detectedLetterNo": "letter/reference number if visible, else empty string",
  "detectedDate": "date string if visible, else empty string",
  "summary": "concise 1-2 sentence summary of what the document requests or communicates"
}
`;

  const parts = [
    { inlineData: { data: buffer.toString('base64'), mimeType: safeMime } },
    { text: prompt },
  ];

  const aiRaw = await callOfficeGemini(prompt, parts, 35000);
  if (!aiRaw) {
    return {
      extractedText: '',
      detectedSender: '',
      detectedReceiver: '',
      detectedSubject: '',
      detectedLetterNo: '',
      detectedDate: '',
      summary: 'Document scanning is temporarily unavailable. Please paste the text into Rough Points manually.',
      usedFallback: true,
    };
  }

  try {
    const cleaned = aiRaw.replace(/```json/gi, '').replace(/```/g, '').trim();
    const jsonStart = cleaned.indexOf('{');
    const jsonEnd = cleaned.lastIndexOf('}');
    const parsed = JSON.parse(jsonStart !== -1 && jsonEnd > jsonStart ? cleaned.slice(jsonStart, jsonEnd + 1) : cleaned);
    return {
      extractedText: String(parsed.extractedText || '').trim(),
      detectedSender: String(parsed.detectedSender || '').trim(),
      detectedReceiver: String(parsed.detectedReceiver || '').trim(),
      detectedSubject: String(parsed.detectedSubject || '').trim(),
      detectedLetterNo: String(parsed.detectedLetterNo || '').trim(),
      detectedDate: String(parsed.detectedDate || '').trim(),
      summary: String(parsed.summary || '').trim(),
      usedFallback: false,
    };
  } catch {
    return {
      extractedText: sanitizePublicLetterText(aiRaw),
      detectedSender: '',
      detectedReceiver: '',
      detectedSubject: '',
      detectedLetterNo: '',
      detectedDate: '',
      summary: 'Text extracted from document.',
      usedFallback: false,
    };
  }
}
