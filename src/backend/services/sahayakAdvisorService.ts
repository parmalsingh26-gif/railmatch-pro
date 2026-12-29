import { GoogleGenAI } from '@google/genai';
import {
  evaluatePostCadreCompatibility,
  resolvePostCadre,
} from '../../data/railwayMasterData';
import { isDbConnected } from '../config/db';
import { ENV } from '../config/env';
import { CommunityPost } from '../models/CommunityPost';
import { TransferRequest } from '../models/TransferRequest';
import { cache } from './cacheService';
import { executeSmartSearch, parseNaturalTransferQuery } from './smartSearchService';

const SAHAYAK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview'] as const;

export interface SahayakActionBtn {
  label: string;
  action: 'navigate' | 'search' | 'quickpost' | 'alert' | 'auth';
  target?: string;
}

export interface SahayakPlanStep {
  step: number;
  title: string;
  detail: string;
  ctaLabel?: string;
  ctaAction?: SahayakActionBtn['action'];
  ctaTarget?: string;
}

export interface SahayakCadreCheck {
  allowed: boolean;
  title: string;
  detail: string;
  ruleRef: string;
}

export interface SahayakResponsePayload {
  reply: string;
  speechText: string;
  cadreCheck?: SahayakCadreCheck;
  actionPlan?: SahayakPlanStep[];
  matches?: any[];
  chains?: any[];
  query?: string;
  actions: SahayakActionBtn[];
  followUps: string[];
  source: string;
  responseMs: number;
}

type ReplyLang = 'devanagari' | 'hinglish' | 'english';

function detectReplyLang(q: string): ReplyLang {
  if (/[\u0900-\u097F]/.test(q)) return 'devanagari';
  if (
    /\b(mujhe|muje|mera|mere|meri|jana|aana|chahiye|dikhao|batao|btao|hai|kya|kaise|krna|karna|plan|aage|bhai|mil|milega|kitne|kaun|niyam|hoga|skta|sakta|lagao|dalo|kardo|bhej|apna|yaha|nahi|nhi|ho|aur|se|me|ke|ka|ki|liye|banaye|banao|loss|fayda|samjhao|smjhao)\b/i.test(
      q
    )
  ) {
    return 'hinglish';
  }
  return 'english';
}

function toSpeechText(raw: string): string {
  return raw
    .replace(/###\s*/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/[#_`]/g, '')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 340);
}

// Ordered longest-first so "Technician C&W" matches before bare "Technician"
const POST_PATTERNS: Array<{ re: RegExp; post: string; department: string; defaultGp: string }> = [
  { re: /\b(?:assistant\s*loco\s*pilot|alp|loco\s*pilot|lp)\b/i, post: 'ALP (Assistant Loco Pilot)', department: 'Mechanical', defaultGp: '1900' },
  { re: /\b(?:tech(?:nician)?\s*(?:iii|ii|i|gr\.?\s*\d+)?\s*(?:c\s*&?\s*w|carriage))\b/i, post: 'Technician C&W', department: 'Mechanical', defaultGp: '1900' },
  { re: /\b(?:tech(?:nician)?\s*(?:iii|ii|i|gr\.?\s*\d+)?\s*trd)\b/i, post: 'Technician TRD', department: 'Electrical', defaultGp: '1900' },
  { re: /\b(?:tech(?:nician)?\s*(?:iii|ii|i|gr\.?\s*\d+)?\s*trs)\b/i, post: 'Technician TRS', department: 'Electrical', defaultGp: '1900' },
  { re: /\b(?:tech(?:nician)?)\b/i, post: 'Technician', department: 'Mechanical', defaultGp: '1900' },
  { re: /\b(?:station\s*master|asm|\bsm\b)\b/i, post: 'Station Master', department: 'Operating (Traffic)', defaultGp: '4200' },
  { re: /\b(?:track\s*maintainer|trackman|gangman)\b/i, post: 'Track Maintainer', department: 'Engineering (Civil)', defaultGp: '1800' },
  { re: /\b(?:pointsman|points\s*man)\b/i, post: 'Pointsman', department: 'Operating (Traffic)', defaultGp: '1800' },
  { re: /\b(?:goods\s*guard|train\s*manager|guard)\b/i, post: 'Train Manager (Goods Guard)', department: 'Operating (Traffic)', defaultGp: '2800' },
  { re: /\b(?:cctc|senior\s*cc\s*tc|cc\/tc)\b/i, post: 'CCTC (Commercial cum Ticket Clerk)', department: 'Commercial', defaultGp: '2000' },
  { re: /\b(?:tte|ticket\s*examiner|ticket\s*collector|\btc\b)\b/i, post: 'TTE', department: 'Commercial', defaultGp: '2000' },
  { re: /\b(?:junior\s*clerk|jr\.?\s*clerk)\b/i, post: 'Junior Clerk', department: 'Personnel', defaultGp: '1900' },
  { re: /\b(?:senior\s*clerk|sr\.?\s*clerk)\b/i, post: 'Senior Clerk', department: 'Personnel', defaultGp: '2800' },
  { re: /\b(?:office\s*superintendent|\bos\b)\b/i, post: 'Office Superintendent', department: 'Personnel', defaultGp: '4200' },
  { re: /\b(?:section\s*controller)\b/i, post: 'Section Controller', department: 'Operating (Traffic)', defaultGp: '4200' },
  { re: /\b(?:trains\s*clerk|tnc)\b/i, post: 'Trains Clerk', department: 'Operating (Traffic)', defaultGp: '1900' },
  { re: /\b(?:je\s*p\.?\s*way|p\.?\s*way\s*je)\b/i, post: 'JE P.Way', department: 'Engineering (Civil)', defaultGp: '4200' },
  { re: /\b(?:junior\s*engineer|\bje\b)\b/i, post: 'Junior Engineer', department: 'Engineering (Civil)', defaultGp: '4200' },
  { re: /\b(?:sse)\b/i, post: 'Senior Section Engineer', department: 'Engineering (Civil)', defaultGp: '4600' },
  { re: /\b(?:esm|signal\s*maintainer)\b/i, post: 'ESM (Signal Maintainer)', department: 'Signal & Telecom (S&T)', defaultGp: '1900' },
  { re: /\b(?:tcm|telecom\s*maintainer)\b/i, post: 'TCM (Telecom Maintainer)', department: 'Signal & Telecom (S&T)', defaultGp: '1900' },
  { re: /\b(?:rpf|constable)\b/i, post: 'RPF Constable', department: 'RPF (Security)', defaultGp: '2000' },
  { re: /\b(?:helper|khalasi)\b/i, post: 'Helper', department: 'Mechanical', defaultGp: '1800' },
  { re: /\b(?:nursing\s*officer|staff\s*nurse)\b/i, post: 'Nursing Officer', department: 'Medical', defaultGp: '4600' },
  { re: /\b(?:pharmacist)\b/i, post: 'Pharmacist', department: 'Medical', defaultGp: '2800' },
];

export function detectTwoPostComparison(
  q: string,
  userTr: any,
  parsedGp?: string | null
): SahayakCadreCheck | undefined {
  const found: Array<{ post: string; department: string; defaultGp: string; cadreId: string }> = [];
  const seenCadres = new Set<string>();

  for (const pat of POST_PATTERNS) {
    if (!pat.re.test(q)) continue;
    // Avoid overlapping Technician C&W / TRD / TRS with generic Technician
    if (pat.post === 'Technician' && found.some((f) => f.post.startsWith('Technician '))) continue;
    const resolved = resolvePostCadre(pat.post, pat.department, parsedGp || pat.defaultGp);
    const key = `${resolved.cadreId}|${pat.post}`;
    if (seenCadres.has(key)) continue;
    seenCadres.add(key);
    found.push({ post: pat.post, department: pat.department, defaultGp: pat.defaultGp, cadreId: resolved.cadreId });
    if (found.length === 2) break;
  }

  let specA: { post: string; department: string; gradePay: string } | null = null;
  let specB: { post: string; department: string; gradePay: string } | null = null;

  if (found.length >= 2) {
    const gp = parsedGp || found[0].defaultGp;
    specA = { post: found[0].post, department: found[0].department, gradePay: gp };
    specB = { post: found[1].post, department: found[1].department, gradePay: parsedGp || found[1].defaultGp };
  } else if (
    found.length === 1 &&
    userTr?.post &&
    /\b(se|with|to|aur|and|vs|ya|sakta|skta|allowed|mutual\s*ho|eligible|possible|compatible|exchange|swap)\b/i.test(q)
  ) {
    const userCadre = resolvePostCadre(userTr.post, userTr.department, userTr.gradePay);
    const targetCadre = resolvePostCadre(found[0].post, found[0].department, parsedGp || found[0].defaultGp);
    if (userCadre.cadreId !== targetCadre.cadreId) {
      specA = { post: userTr.post, department: userTr.department, gradePay: String(userTr.gradePay || '1800') };
      specB = { post: found[0].post, department: found[0].department, gradePay: parsedGp || found[0].defaultGp };
    }
  }

  if (!specA || !specB) return undefined;

  // If query explicitly says GP 1800 / Level-1, force both specs to 1800 so RBE 99/2018 evaluates properly
  if (parsedGp === '1800' || /\b(?:level\s*-?\s*1|l\s*-?\s*1|group\s*d)\b/i.test(q)) {
    specA.gradePay = '1800';
    specB.gradePay = '1800';
  }

  const evalRes = evaluatePostCadreCompatibility(specA, specB);
  return {
    allowed: evalRes.allowed,
    title: evalRes.allowed
      ? `Allowed: ${specA.post} ↔ ${specB.post}`
      : `Not Allowed: ${specA.post} ↔ ${specB.post}`,
    detail: evalRes.reason,
    ruleRef: evalRes.ruleRef || 'IREM Vol-I Para 226',
  };
}

function sanitizePublicReply(text: string): string {
  return text
    .replace(/\b(?:gemini(?:[\s-]*[\d.a-z-]+)?|google\s+ai|llm|large\s+language\s+model|mongodb|mongoose|jwt|bcrypt)\b/gi, 'IRMutual')
    .replace(/\b(?:mutual\s+transfer\s+all\s+zone\s*-?\s*channel|telegram\s+channel|whatsapp\s+scraping)\b/gi, 'verified directory')
    .trim();
}

function buildTailoredActionPlan(opts: {
  lang: ReplyLang;
  hasMatches: boolean;
  hasChains: boolean;
  hasSearchQuery: boolean;
  effectiveQuery?: string;
  wantsForms: boolean;
  wantsCalculator: boolean;
  cadreCheck?: SahayakCadreCheck;
}): SahayakPlanStep[] {
  const hi = opts.lang === 'devanagari';
  const hg = opts.lang === 'hinglish';

  if (opts.cadreCheck && !opts.cadreCheck.allowed) {
    return [
      {
        step: 1,
        title: hi ? 'समान कैडर / पद चुनें' : hg ? 'Same Cadre / Post Partner Chunein' : 'Filter Same-Cadre Partners',
        detail: hi
          ? `${opts.cadreCheck.ruleRef} के अनुसार केवल समकक्ष कैडर में ही म्यूचुअल संभव है।`
          : hg
            ? `${opts.cadreCheck.ruleRef} ke hisab se sirf same/merged cadre me hi mutual apply ho sakta hai.`
            : `Per ${opts.cadreCheck.ruleRef}, submit mutual transfer only within the same or officially merged cadre.`,
        ctaLabel: hi ? 'डायरेक्टरी खोजें' : 'Open Directory',
        ctaAction: 'navigate',
        ctaTarget: 'search',
      },
      {
        step: 2,
        title: hi ? 'पात्रता नियम जाँचें' : hg ? 'Official Eligibility Check Karein' : 'Run Eligibility Check',
        detail: hi
          ? 'मेडिकल (A1–C2), ग्रेड पे और SC/ST/OBC रोस्टर की पूरी जाँच करें।'
          : hg
            ? 'Grade Pay, Medical (A1–C2), aur SC/ST/OBC roster match verify karein.'
            : 'Verify Grade Pay, medical classification (A1–C2), and reservation roster compatibility.',
        ctaLabel: hi ? 'Eligibility Checker' : 'Check Eligibility',
        ctaAction: 'navigate',
        ctaTarget: 'rules',
      },
      {
        step: 3,
        title: hi ? '3-वे चेन विकल्प देखें' : hg ? '3-Way Chain Try Karein' : 'Explore 3-Way Chain Routes',
        detail: hi
          ? 'अगर सीधा साथी नहीं मिले, तो समान पद में 3-वे चेन से अपने ज़ोन पहुँचें।'
          : hg
            ? 'Direct 1-to-1 na mile to same post ke 3-way chain route se apne division pahunchein.'
            : 'Use same-cadre 3-way chains when a direct one-to-one partner is unavailable.',
        ctaLabel: hi ? 'मैच व चेन देखें' : 'View Chains',
        ctaAction: 'navigate',
        ctaTarget: 'matchmaker',
      },
    ];
  }

  if (opts.hasMatches) {
    return [
      {
        step: 1,
        title: hi ? 'पार्टनर से तुरंत संपर्क करें' : hg ? 'Top Match Se Direct Call / WhatsApp Karein' : 'Contact Top Partner(s)',
        detail: hi
          ? 'नीचे दिए मैच कार्ड से Call, WhatsApp या HRMS Connect भेजकर सहमति पक्की करें।'
          : hg
            ? 'Neeche diye cards se Call, WhatsApp, ya HRMS Connect karke mutual consent confirm karein.'
            : 'Use Call, WhatsApp, or HRMS Connect on the cards below to confirm mutual consent.',
      },
      {
        step: 2,
        title: hi ? 'पात्रता और सीनियरिटी लॉस जाँचें' : hg ? 'Roster, Medical & Seniority Check Karein' : 'Verify Rules & Seniority Impact',
        detail: hi
          ? 'Para 310 बॉटम सीनियरिटी, RBE 131/2017 रोस्टर और मेडिकल स्टैंडर्ड पहले जाँचें।'
          : hg
            ? 'Para 310 bottom seniority, 7th CPC pay protection aur medical category pehle verify karein.'
            : 'Confirm Para 310 bottom seniority, 7th CPC pay protection, and RBE 131/2017 roster rules.',
        ctaLabel: hi ? 'Calculator खोलें' : 'Open Calculator',
        ctaAction: 'navigate',
        ctaTarget: 'calculator',
      },
      {
        step: 3,
        title: hi ? '12 ऑफिशियल PDF फॉर्म तैयार करें' : hg ? 'Joint Annexure-A + Affidavit PDF Banayein' : 'Generate Joint Annexure-A & File Pack',
        detail: hi
          ? 'एक क्लिक में Joint Annexure-A, Affidavit, Vigilance Cert और 6-in-1 DRM File Pack प्रिंट करें।'
          : hg
            ? '1 click me 18-row Joint Annexure-A, Affidavit, Vigilance Cert aur 6-in-1 DRM File Pack download karein.'
            : 'Print the 18-row Joint Annexure-A, Stamp Paper Affidavit, and 6-in-1 DRM File Pack PDF.',
        ctaLabel: hi ? 'Forms Studio खोलें' : 'Forms & PDF Studio',
        ctaAction: 'navigate',
        ctaTarget: 'forms',
      },
      {
        step: 4,
        title: hi ? 'HRMS पर जॉइंट आवेदन जमा करें' : hg ? 'HRMS Submit → DRM(P) NOC Track Karein' : 'Submit on HRMS & Track NOC',
        detail: hi
          ? 'Supervisor Forwarding → Parent DRM(P) NOC → Receiving DRM(P) NOC → Final Order।'
          : hg
            ? 'HRMS submit → Supervisor Forwarding → Parent DRM(P) NOC → Accepting DRM(P) NOC → Relieving.'
            : 'Follow: HRMS Submit → Supervisor Forwarding → Parent & Accepting DRM(P) NOC → Relieving.',
        ctaLabel: hi ? 'HRMS गाइड देखें' : '8-Step HRMS Guide',
        ctaAction: 'navigate',
        ctaTarget: 'guide',
      },
    ];
  }

  if (opts.hasChains) {
    return [
      {
        step: 1,
        title: hi ? '3-वे चेन मैप देखें' : hg ? '3-Way Chain Bridge Map Kholen' : 'Inspect the 3-Way Chain Bridge',
        detail: hi
          ? 'तीनों साथियों का रूट (A→B→C→A) और ग्रेड पे संगतता चेक करें।'
          : hg
            ? 'Teeno employees ka A→B→C→A route aur grade pay compatibility verify karein.'
            : 'Verify the A→B→C→A loop and confirm matching post & pay level across all three legs.',
        ctaLabel: hi ? 'चेन मैप खोलें' : 'View Chain Map',
        ctaAction: opts.effectiveQuery ? 'search' : 'navigate',
        ctaTarget: opts.effectiveQuery || 'matchmaker',
      },
      {
        step: 2,
        title: hi ? 'दोनों पार्टनर्स से एक साथ बात करें' : hg ? 'Partner 1 & 2 Se Coordinate Karein' : 'Coordinate Both Chain Partners',
        detail: hi
          ? 'तीनों पक्षों की लिखित सहमति के बाद ही HRMS प्रक्रिया शुरू करें।'
          : hg
            ? 'Dono partners ko Call/WhatsApp karke same time mutual agreement finalize karein.'
            : 'Call or WhatsApp both partners to align timelines and confirm unconditional consent.',
      },
      {
        step: 3,
        title: hi ? '3-वे जॉइंट PDF पैक बनाएं' : hg ? '3-Way Joint Application PDF Banayein' : 'Draft 3-Way Joint Application',
        detail: hi
          ? 'Forms Studio से 3-Way Joint Application और Annexure-A तैयार करें।'
          : hg
            ? 'Forms Studio se 3-Way Joint Application + Annexure-A print karke submit karein.'
            : 'Prepare the 3-Way Joint Application and Annexure-A proformas for all three divisions.',
        ctaLabel: hi ? 'Forms Studio खोलें' : 'Open Forms Studio',
        ctaAction: 'navigate',
        ctaTarget: 'forms',
      },
    ];
  }

  if (opts.hasSearchQuery) {
    return [
      {
        step: 1,
        title: hi ? '10 सेकंड में अपना ट्रांसफर डालें' : hg ? 'Apna Transfer 10 Sec Me Post Karein' : 'Post Your Transfer in 10s',
        detail: hi
          ? 'ताकि आपके रूट पर आने वाले साथी आपको सीधे कॉल या WhatsApp कर सकें।'
          : hg
            ? 'Paste bio-data karke apna listing live karein taaki matching partners aapko contact kar sakein.'
            : 'Publish your bio-data so incoming partners on this corridor can discover and call you directly.',
        ctaLabel: hi ? 'अभी पोस्ट करें' : 'Post My Transfer',
        ctaAction: 'quickpost',
      },
      {
        step: 2,
        title: hi ? 'Auto Match Alert चालू करें' : hg ? 'Is Route Par Auto Match Alert Lagayein' : 'Activate Auto Match Alert',
        detail: hi
          ? 'नया साथी आते ही आपको तुरंत सूचना मिल जाएगी।'
          : hg
            ? 'Jaise hi koi naya matching partner add hoga, aapko turant notification milegi.'
            : 'Get notified automatically as soon as a compatible listing is added on this route.',
        ctaLabel: hi ? 'अलर्ट लगाएं' : 'Set Match Alert',
        ctaAction: 'alert',
        ctaTarget: opts.effectiveQuery,
      },
      {
        step: 3,
        title: hi ? 'नज़दीकी मंडल और दस्तावेज़ तैयार रखें' : hg ? 'Nearby Divisions & Documents Ready Rakhein' : 'Broaden Corridor & Prep File',
        detail: hi
          ? 'आस-पास के मंडल चेक करें और Seniority / Pay impact पहले से जान लें।'
          : hg
            ? 'Nearby divisions explore karein aur Forms Studio se Annexure-A draft pehle taiyar rakhein.'
            : 'Check surrounding divisions and review seniority/pay rules & DRM proformas in advance.',
        ctaLabel: hi ? 'Calculator / Rules' : 'Open Calculator',
        ctaAction: 'navigate',
        ctaTarget: 'calculator',
      },
    ];
  }

  if (opts.wantsForms) {
    return [
      {
        step: 1,
        title: hi ? 'पार्टनर चुनें या डेटा भरें' : hg ? 'Partner Auto-Fill Ya Details Bharein' : 'Auto-Fill Both Employees',
        detail: hi
          ? 'किसी भी मैच कार्ड पर PDF बटन दबाकर दोनों का डेटा तुरंत भरें।'
          : hg
            ? 'Match card par PDF icon dabayein — dono employees ka data Annexure-A me auto-fill hoga.'
            : 'Tap the PDF icon on any match card or enter both employees’ service details.',
        ctaLabel: hi ? 'Forms Studio खोलें' : 'Open Forms Studio',
        ctaAction: 'navigate',
        ctaTarget: 'forms',
      },
      {
        step: 2,
        title: hi ? '6-in-1 DRM File Pack प्रिंट करें' : hg ? '6-in-1 DRM File Pack Download Karein' : 'Print 6-in-1 DRM File Pack',
        detail: hi
          ? 'Joint Annexure-A, Affidavit, Vigilance/APAR Cert, Relieving & Joining Report ek sath.'
          : hg
            ? '18-row Joint Annexure-A, Stamp Affidavit, Vigilance/APAR Cert, NOC & Joining Report ek click me.'
            : 'Download Joint Annexure-A, Affidavit, Vigilance/APAR Cert, Relieving & Joining formats together.',
      },
      {
        step: 3,
        title: hi ? 'HRMS पर अपलोड करें' : hg ? 'Signed Copy HRMS Par Upload Karein' : 'Upload Signed Pack on HRMS',
        detail: hi
          ? 'दोनों हस्ताक्षर और Bill Unit / Pay Slip लगाकर Supervisor को forward करें।'
          : hg
            ? 'Dono signatures, latest pay slip aur caste/qual cert lagakar HRMS par forward karein.'
            : 'Attach both signatures, latest pay slip, and qualification/category certificates on HRMS.',
        ctaLabel: hi ? 'HRMS गाइड' : '8-Step HRMS Guide',
        ctaAction: 'navigate',
        ctaTarget: 'guide',
      },
    ];
  }

  if (opts.wantsCalculator) {
    return [
      {
        step: 1,
        title: hi ? 'Seniority व Pay Calculator खोलें' : hg ? 'Seniority & Pay Calculator Kholen' : 'Run Seniority & Pay Calculator',
        detail: hi
          ? 'Para 310 bottom seniority, 7th CPC pay protection और reversion impact तुरंत निकालें।'
          : hg
            ? 'Basic Pay, Level aur Promotee/DR select karke exact Para 310 & pay protection check karein.'
            : 'Compute Para 310 bottom seniority, 7th CPC pay protection, and reversion rules accurately.',
        ctaLabel: hi ? 'Calculator खोलें' : 'Open Calculator',
        ctaAction: 'navigate',
        ctaTarget: 'calculator',
      },
      {
        step: 2,
        title: hi ? 'RBE 131/2017 रोस्टर जांचें' : hg ? 'Category & Medical Fit Verify Karein' : 'Verify Category & Medical Fit',
        detail: hi
          ? 'UR/OBC/SC/ST रोस्टर और IRMM मेडिकल श्रेणी (A1–C2) कन्फर्म करें।'
          : hg
            ? 'Same-category ya Appointed-Against-UR rule aur medical hierarchy verify karein.'
            : 'Confirm reservation roster eligibility and IRMM medical classification compatibility.',
        ctaLabel: hi ? 'Eligibility Checker' : 'Check Eligibility',
        ctaAction: 'navigate',
        ctaTarget: 'rules',
      },
      {
        step: 3,
        title: hi ? 'फैसले के बाद लाइव मैच खोजें' : hg ? 'Verified Matches & Chains Dekhein' : 'Find Eligible Matches',
        detail: hi
          ? 'अपने ग्रेड पे और मंडल के अनुसार लाइव 2-वे व 3-वे मैच खोजें।'
          : hg
            ? 'Apne division aur post ke live 2-way & 3-way mutual matches dekhein.'
            : 'Proceed directly to rule-validated 2-way and 3-way transfer cycles.',
        ctaLabel: hi ? 'मैच देखें' : 'View Matches',
        ctaAction: 'navigate',
        ctaTarget: 'matchmaker',
      },
    ];
  }

  return [
    {
      step: 1,
      title: hi ? 'अपना सही रूट और पद खोजें' : hg ? 'Route & Post Live Search Karein' : 'Search Your Exact Corridor',
      detail: hi
        ? 'जैसे "Bhavnagar se Jaipur ALP" लिखें — सटीक, नज़दीकी और 3-वे चेन तुरंत मिलेंगी।'
        : hg
          ? 'Jaise "Bhavnagar se Jaipur ALP" likhein — exact, nearby aur 3-way chains mil jayengi.'
          : 'Enter your corridor and post to discover direct swaps, nearby divisions, and 3-way chains.',
      ctaLabel: hi ? 'डायरेक्टरी खोलें' : 'Open Directory',
      ctaAction: 'navigate',
      ctaTarget: 'search',
    },
    {
      step: 2,
      title: hi ? 'पात्रता नियम कन्फर्म करें' : hg ? 'Cadre, Roster & Pay Check Karein' : 'Validate IREM Para 226 Rules',
      detail: hi
        ? 'Post-to-post cadre rule, SC/ST/OBC roster, और Para 310 seniority जाँचें।'
        : hg
          ? 'Eligibility Checker & Calculator se cadre, roster aur pay impact confirm karein.'
          : 'Verify cadre equivalence, reservation roster, medical fit, and seniority impact.',
      ctaLabel: hi ? 'Eligibility Checker' : 'Check Eligibility',
      ctaAction: 'navigate',
      ctaTarget: 'rules',
    },
    {
      step: 3,
      title: hi ? 'ऑफिशियल Proforma PDF बनाएं' : hg ? '12 Official Proformas Print Karein' : 'Generate DRM-Ready File Pack',
      detail: hi
        ? 'Joint Annexure-A, Affidavit और 6-in-1 DRM File Pack एक क्लिक में डाउनलोड करें।'
        : hg
          ? 'Joint Annexure-A + Affidavit + 6-in-1 DRM File Pack ek click me taiyar karein.'
          : 'Prepare Joint Annexure-A, Affidavit, and all DRM(P) clearance forms instantly.',
      ctaLabel: hi ? 'Forms Studio' : 'Forms & PDF',
      ctaAction: 'navigate',
      ctaTarget: 'forms',
    },
    {
      step: 4,
      title: hi ? 'HRMS Apply & NOC Tracking' : hg ? 'HRMS Par Apply & Track Karein' : 'Apply & Track via HRMS',
      detail: hi
        ? 'आवेदन जमा करने से लेकर Relieving & Joining तक के 8 चरण समझें।'
        : hg
          ? '8-step HRMS guide follow karke Parent/Accepting DRM(P) NOC track karein.'
          : 'Follow the complete 8-step HRMS workflow through relieving and joining orders.',
      ctaLabel: hi ? 'HRMS गाइड' : 'View HRMS Guide',
      ctaAction: 'navigate',
      ctaTarget: 'guide',
    },
  ];
}

function buildFollowUps(opts: {
  lang: ReplyLang;
  hasMatches: boolean;
  hasChains: boolean;
  wantsForms: boolean;
  wantsCalculator: boolean;
  cadreCheck?: SahayakCadreCheck;
}): string[] {
  if (opts.lang === 'devanagari') {
    if (opts.wantsForms) {
      return ['HRMS से apply करने का पूरा प्रोसेस', 'Bottom seniority व Pay loss बताओ', 'SC/ST रोस्टर नियम क्या है?', 'मेरे मैच दिखाओ'];
    }
    if (opts.wantsCalculator) {
      return ['Joint Annexure-A PDF कैसे बनाएं?', 'Promotee reversion नियम बताओ', 'HRMS NOC में कितना समय लगता है?', 'मेरे मैच दिखाओ'];
    }
    return ['HRMS से apply करने का पूरा प्लान', 'Seniority व Pay पर क्या असर होगा?', 'Joint Annexure-A PDF कैसे बनाएं?', 'ALP और Technician mutual हो सकता है?'];
  }
  if (opts.lang === 'hinglish') {
    if (opts.hasMatches || opts.hasChains) {
      return ['HRMS me apply karne ka step-by-step plan', 'Seniority & Pay protection samjhao', 'Joint Annexure-A PDF kaise banaye?', 'SC/ST & Medical rule check'];
    }
    if (opts.cadreCheck) {
      return ['Same cadre matches dikhao', 'Level-1 RBE 99/2018 rule batao', 'Seniority & Pay impact batao', '12 Official Forms list'];
    }
    return ['Jaipur ALP matches & full plan', 'Kota se Jaipur 3-way chain', 'HRMS NOC me kitna time lagta hai?', 'Joint Annexure-A PDF format'];
  }
  if (opts.hasMatches || opts.hasChains) {
    return ['Step-by-step HRMS application plan', 'Explain seniority & pay protection', 'How to draft Joint Annexure-A PDF?', 'Check SC/ST & medical rules'];
  }
  return ['Jaipur ALP matches & full plan', 'Kota to Jaipur 3-way chain', 'Can ALP mutual with Technician?', 'Full 8-step HRMS process & PDFs'];
}

function buildDeterministicSahayakReply(opts: {
  q: string;
  lang: ReplyLang;
  cadreCheck?: SahayakCadreCheck;
  searchResult?: { exactTotal: number; nearbyTotal: number; chainCount: number; label: string; topName?: string; topRoute?: string };
  wantsForms: boolean;
  wantsCalculator: boolean;
  wantsRoadmap: boolean;
  wantsQuickPost: boolean;
}): string {
  const parts: string[] = [];
  const qLow = opts.q.toLowerCase();
  const hi = opts.lang === 'devanagari';
  const hg = opts.lang === 'hinglish';

  if (opts.cadreCheck) {
    parts.push(
      `${opts.cadreCheck.allowed ? '✅' : '⛔'} **${opts.cadreCheck.title}** (${opts.cadreCheck.ruleRef})\n${opts.cadreCheck.detail}`
    );
  }

  if (opts.searchResult) {
    const s = opts.searchResult;
    if (s.exactTotal > 0 || s.nearbyTotal > 0 || s.chainCount > 0) {
      parts.push(
        hi
          ? `### लाइव डेटाबेस परिणाम (${s.label})\n• **${s.exactTotal}** सटीक लिस्टिंग • **${s.nearbyTotal}** नज़दीकी विकल्प • **${s.chainCount}** 3-वे चेन रूट` +
            (s.topName ? `\n• टॉप मैच: **${s.topName}** (${s.topRoute || ''})` : '')
          : hg
            ? `### Live Results (${s.label})\n• **${s.exactTotal}** exact matches • **${s.nearbyTotal}** nearby options • **${s.chainCount}** 3-way chain routes` +
              (s.topName ? `\n• Top pick: **${s.topName}** (${s.topRoute || ''})` : '')
            : `### Live Results (${s.label})\n• **${s.exactTotal}** exact listings • **${s.nearbyTotal}** nearby options • **${s.chainCount}** 3-way chain routes` +
              (s.topName ? `\n• Top match: **${s.topName}** (${s.topRoute || ''})` : '')
      );
    } else {
      parts.push(
        hi
          ? `अभी **${s.label}** पर सीधा मैच लाइव नहीं है — नीचे दिए प्लान के अनुसार अपना ट्रांसफर पोस्ट करके **Auto Match Alert** चालू कर दें।`
          : hg
            ? `Abhi **${s.label}** par direct match live nahi hai — neeche diye plan ke mutabik apna transfer post karein aur **Auto Match Alert** lagayein.`
            : `No direct match is live for **${s.label}** right now — post your request and activate an **Auto Match Alert** using the plan below.`
      );
    }
  }

  if (opts.wantsForms) {
    parts.push(
      hi
        ? '### 12 आधिकारिक DRM(P)-स्वीकृत PDF फॉर्म तैयार हैं\n• 18-रो **Joint Annexure-A / Proforma-D** (Bill Unit, Basic Pay, DOP, D&AR/Vigilance/APAR सहित)\n• Notarized Stamp Paper Affidavit, Vigilance/APAR Certificate, Post-NOC Relieving & Joining Report\n• One-Way IRRT/IDRT & **6-in-1 DRM File Pack PDF** (एक क्लिक में प्रिंट)'
        : '### 12 Official DRM(P)-Accepted Proformas Ready\n• **18-row Joint Annexure-A / Proforma-D** (Bill Unit, Basic Pay, DOP, D&AR/Vigilance/APAR, Sr. DPO seal)\n• Notarized Stamp Paper Affidavit, Office Vigilance/APAR Cert, Post-NOC Relieving, Joining Report & One-Way IRRT/IDRT\n• Download the complete **6-in-1 DRM File Pack PDF** in one click from Forms Studio.'
    );
  } else if (opts.wantsCalculator) {
    parts.push(
      hi
        ? '### सीनियरिटी एवं वेतन नियम (Para 310 & 7th CPC)\n• **Bottom Seniority (RBE 131/2017):** दोनों कर्मचारियों को नवीन यूनिट में दोनों में से जूनियर की सीनियरिटी मिलती है।\n• **Pay Protection:** समान ग्रेड पे में बेसिक पे सुरक्षित रहता है; Promotee reversion (RBE 134/2007) होने पर इनिशियल ग्रेड पे के अनुसार पे-फिक्सेशन होता है।\n• **No Backtracking (RBE 08/2019):** ऑर्डर जारी होने के बाद आवेदन वापस लेना सख्त मना है।'
        : '### Seniority & 7th CPC Pay Protection Summary\n• **Bottom Seniority (Para 310 & RBE 131/2017):** Both employees take the seniority of the junior-most among the two in the receiving unit.\n• **Pay Protection:** In same Grade Pay exchanges, existing basic pay is protected; reversion cases (RBE 134/2007) refix pay at initial recruitment GP.\n• **No Withdrawal (RBE 08/2019):** Backtracking after transfer orders is prohibited.'
    );
  } else if (opts.wantsQuickPost) {
    parts.push(
      hg
        ? '### 10 Second Me Apna Transfer Live Karein\nApna purana transfer message seedha paste karein — Zone, Division, Post aur Grade Pay auto-fill ho jayenge aur aapko turant matching partners + 3-way chains dikhengi.'
        : '### Publish Your Transfer in 10 Seconds\nPaste your existing bio-data text to auto-fill Zone, Division, Post, and Grade Pay, immediately revealing compatible matches & 3-way chains.'
    );
  } else if (/(sc|st|obc|category|roster|आरक्षण)/i.test(qLow)) {
    parts.push(
      '### Reservation Roster Rules (RBE 131/2017 & 22/2018)\n• Mutual transfer normally happens within the same community (**UR↔UR, OBC↔OBC, SC↔SC, ST↔ST**).\n• **Exception:** An SC/ST employee appointed on own merit against an **UR vacancy** ("Appointed Against UR") can exchange with an UR employee.'
    );
  } else if (/(revert|reversion|promotee|\biti\b)/i.test(qLow)) {
    parts.push(
      '### Promotee Reversion Rule (RBE 134/2007 & 21/2014)\n• If a Promotee lacks the direct-recruitment qualification (ITI / Diploma / B.Tech / Act Apprentice) when exchanging with a Direct Recruit in the same Grade Pay, the Promotee must give written consent to revert to the initial recruitment Grade Pay.'
    );
  } else if (/(medical|\ba1\b|\bb1\b|\bc1\b)/i.test(qLow)) {
    parts.push(
      '### Medical Classification (IRMM Vol-I)\n• Hierarchy: **A1 > A2 > A3 > B1 > B2 > C1 > C2**.\n• Higher medical fit employee can move to lower post (**A1 → B1 allowed**), not vice versa (**B1 → A1 restricted**). Fresh PME may be required before relieving.'
    );
  } else if (opts.wantsRoadmap || parts.length === 0) {
    parts.push(
      hi
        ? '### संपूर्ण म्यूचुअल ट्रांसफर रोडमैप (IREM Vol-I Para 226)\n1. **पार्टनर व कैडर जाँच:** समान पद/ग्रेड पे, रोस्टर और मेडिकल फिट कन्फर्म करें।\n2. **दस्तावेज़ व PDF:** Forms Studio से 6-in-1 DRM File Pack तैयार करें।\n3. **HRMS सबमिट:** दोनों कर्मचारी जॉइंट आवेदन भरें → Supervisor Forwarding।\n4. **NOC व आदेश:** Parent DRM(P) NOC → Accepting DRM(P) NOC → Final Order व Relieving (आमतौर पर 2–6 माह)।'
        : '### Complete Mutual Transfer Roadmap (IREM Vol-I Para 226)\n1. **Match & Verify:** Confirm same cadre/GP, RBE 131/2017 roster, and IRMM medical fit.\n2. **Prepare File Pack:** Download Joint Annexure-A + Affidavit + Vigilance/APAR Cert (6-in-1 DRM Pack).\n3. **Submit on HRMS:** Both employees submit joint consent → Supervisor Forwarding.\n4. **DRM(P) NOC & Relieving:** Parent DRM(P) NOC → Accepting DRM(P) NOC → Final Order (typical timeline: 2–6 months).'
    );
  }

  return parts.join('\n\n');
}

async function callSahayakGemini(
  systemInstruction: string,
  history: Array<{ role: 'user' | 'model'; text: string }>,
  userMessage: string
): Promise<string | null> {
  if (!ENV.GEMINI_API_KEY) return null;
  const ai = new GoogleGenAI({ apiKey: ENV.GEMINI_API_KEY });

  for (const model of SAHAYAK_MODELS) {
    let timer: NodeJS.Timeout | undefined;
    try {
      const chat = ai.chats.create({
        model,
        config: { systemInstruction },
        history: history.slice(-6).map((m) => ({
          role: m.role,
          parts: [{ text: String(m.text || '').slice(0, 800) }],
        })),
      });
      const resp = await Promise.race([
        chat.sendMessage({ message: userMessage }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('sahayak_timeout')), 6500);
        }),
      ]);
      const text = resp.text?.trim();
      if (text) return sanitizePublicReply(text);
    } catch (err: any) {
      const msg = String(err?.message || '');
      const isNotFound = msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('no longer available');
      if (!isNotFound) return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return null;
}

export async function buildSahayakResponse(params: {
  message: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  user: any;
  transferRequest: any;
  isAuthenticated: boolean;
  skipGemini?: boolean;
}): Promise<SahayakResponsePayload> {
  const startedAt = Date.now();
  const q = params.message.trim();
  const qLower = q.toLowerCase();
  const lang = detectReplyLang(q);
  const hi = lang === 'devanagari';
  const hg = lang === 'hinglish';
  const { user, transferRequest: tr, isAuthenticated } = params;

  const finish = (
    payload: Omit<SahayakResponsePayload, 'speechText' | 'responseMs'> & { speechText?: string }
  ): SahayakResponsePayload => ({
    ...payload,
    reply: sanitizePublicReply(payload.reply),
    speechText: payload.speechText || toSpeechText(payload.reply),
    responseMs: Date.now() - startedAt,
  });

  // 1. Instant rich greeting with live listing count
  if (/^(hi|hello|hey|namaste|namaskar|hlo|help|madad|start|salam|ram ram|jai hind)[!.?\s]*$/i.test(qLower)) {
    let totalLive = cache.get<number>('sahayak:total') || 0;
    if (!totalLive && isDbConnected()) {
      const [a, c] = await Promise.all([
        TransferRequest.countDocuments({ isActive: true }).maxTimeMS(2000),
        CommunityPost.countDocuments({ isActive: true }).maxTimeMS(2000),
      ]);
      totalLive = a + c;
      cache.set('sahayak:total', totalLive, 60_000);
    }
    const greeting = hi
      ? `नमस्ते${user?.name ? ` ${user.name.split(' ')[0]} जी` : ''}! मैं **IRMutual लाइव सहायक** हूँ — अभी **${totalLive > 0 ? totalLive.toLocaleString('en-IN') : '3,500+'} सक्रिय लिस्टिंग** लाइव हैं।\n\nमैं आपको लाइव मैच, 3-वे चेन, Post-to-Post कैडर नियम, सीनियरिटी/पे कैलकुलेशन, 12 ऑफिशियल PDF फॉर्म और **आगे का पूरा स्टेप-बाय-स्टेप प्लान** एक साथ देता हूँ!`
      : hg
        ? `Namaste${user?.name ? ` ${user.name.split(' ')[0]} ji` : ''}! Main **IRMutual Live Sahayak** hoon — abhi **${totalLive > 0 ? totalLive.toLocaleString('en-IN') : '3,500+'} active listings** live hain.\n\nMujhse bolkar ya likhkar puchhein: live matches, 3-way chains, post-to-post cadre rules, seniority/pay calculator, 12 official PDF forms aur **aage ka poora step-by-step plan**!`
        : `Namaste${user?.name ? ` ${user.name.split(' ')[0]}` : ''}! I am **IRMutual Live Sahayak**, connected to **${totalLive > 0 ? totalLive.toLocaleString('en-IN') : '3,500+'} active listings** across all 18 zones.\n\nAsk me for live matches, 3-way chains, post-to-post cadre rules, seniority/pay calculations, 12 official DRM PDF proformas, and your **complete step-by-step action plan**!`;

    return finish({
      reply: greeting,
      actions: [
        { label: hi ? 'मेरा ट्रांसफर डालें' : 'Post My Transfer', action: 'quickpost' },
        { label: hi ? '12 फॉर्म व PDF' : '12 Forms & PDF', action: 'navigate', target: 'forms' },
        { label: hi ? 'Seniority Calculator' : 'Pay Calculator', action: 'navigate', target: 'calculator' },
      ],
      followUps: buildFollowUps({ lang, hasMatches: false, hasChains: false, wantsForms: false, wantsCalculator: false }),
      source: 'live-concierge',
    });
  }

  // 2. Detect intents in parallel
  const wantsTaStudio = /\b(ta\s*bill|travelling\s*allowance|traveling\s*allowance|contingency|ga[\s-]?31|da\s*rate|tour\s*bill|conveyance\s*bill|wr\s*ta)\b/i.test(qLower);
  const wantsOfficeLetters = /(office\s*letter|letter\s*likh|letter\s*draft|draft\s*(?:a\s*)?letter|memo\s*draft|office\s*note|d\.?o\.?\s*letter|circular\s*draft|application\s*draft|scan\s*letter|letterhead|rajbhasha|पत्र\s*लिख|ऑफिस\s*लेटर|मेमो\s*लिख|ऑफिस\s*नोट)/i.test(qLower);
  const wantsMyMatches = /(mera|mere|my)\s*(match|route|chain|partner|transfer)|mere liye|for me/i.test(qLower);
  const wantsForms = /(annexure|proforma|pdf|download\s*form|affidavit|noc\s*form|relieving|joining\s*report|undertaking|cover\s*letter|format|12\s*form)/i.test(qLower);
  const wantsCalculator = /(seniority|वरिष्ठ|pay\s*protection|basic\s*pay|salary|reversion|para\s*310|calculate|calculator|kitna\s*loss|kitna\s*fayda|loss|fayda)/i.test(qLower);
  const wantsQuickPost = /(post\s*kar|upload|apna\s*data|data\s*dal|add\s*my|list\s*my|mera\s*post|register\s*transfer|form\s*bhar)/i.test(qLower);
  const wantsRoadmap = /(plan|aage|process|step|kaise|how\s*to|apply|hrms|timeline|kitna\s*time|kya\s*karu|kya\s*kre|roadmap|next)/i.test(qLower);

  if (wantsTaStudio) {
    return finish({
      reply: hi
        ? '### TA & Contingency Bill Studio (7th CPC — 01.01.2024 Rates)\n• **Level 1–5:** ₹625/दिन • **Level 6–8:** ₹1,000/दिन • **Level 9–11:** ₹1,125/दिन • **Level 12–13:** ₹1,250/दिन • **Level 14+:** ₹1,500/दिन\n• **Absence:** <6 hrs = 30%, 6–12 hrs = 70%, >12 hrs = 100%\n• **Road Mileage:** Auto/Scooter ₹15/km • Car/Taxi ₹30/km\n• **Official Exports:** G.A. 31 और Western Railway (WR) दोनों के लिए Excel, PDF और ZIP तैयार करें!'
        : '### TA & Contingency Bill Studio (7th CPC — DA ≥50% Rates)\n• **Level 1–5:** ₹625/day • **Level 6–8:** ₹1,000/day • **Level 9–11:** ₹1,125/day • **Level 12–13:** ₹1,250/day • **Level 14+:** ₹1,500/day\n• **Absence Tiers:** <6 hrs = 30%, 6–12 hrs = 70%, >12 hrs = 100% (Midnight `-` & Pure Halt rules built in)\n• **Contingency Mileage:** Auto/Scooter ₹15/km • Car/Taxi ₹30/km\n• Export official **G.A. 31 & Western Railway (WR) Excel, PDF & ZIP** inside the dedicated TA Studio!',
      actions: [
        { label: hi ? 'TA & Contingency Studio खोलें' : 'Open TA & Contingency Studio', action: 'navigate', target: 'ta-studio' },
        { label: hi ? 'म्यूचुअल मैच देखें' : 'Browse Mutual Matches', action: 'navigate', target: 'matchmaker' },
      ],
      followUps: hi
        ? ['मेरे मैच दिखाओ', 'Joint Annexure-A PDF कैसे बनाएं?', 'HRMS से apply करने का प्रोसेस']
        : ['Jaipur ALP matches & full plan', 'Joint Annexure-A PDF format', 'Full HRMS apply process & PDFs'],
      source: 'ta-studio-guide',
    });
  }

  if (wantsOfficeLetters) {
    return finish({
      reply: hi
        ? '### रेलवे ऑफिस लेटर व मेमो स्टूडियो (हिन्दी / English / Bilingual)\n• **फॉर्मेट्स:** Official Letter, Memo, Office Note, Proposal, Office Order, Circular व D.O. Letter\n• **18 ज़ोन लेटरहेड:** हिन्दी + अंग्रेज़ी द्विभाषी राजभाषा लेटरहेड और कस्टम लोगो/वॉटरमार्क\n• **स्मार्ट स्कैन:** पुराने लेटर या PDF की फोटो अपलोड कर **Auto-Reply** या **Office Note** तुरंत तैयार करें\n• **एक्सपोर्ट:** सीधा A4 प्रिंट, **Searchable PDF** और संपादन योग्य **Word (.docx)** डाउनलोड करें!'
        : '### Indian Railways Office Letter Studio (English / Hindi / Bilingual)\n• **Formats:** Official Letter, Memo, Office Note, Proposal, Office Order, Circular & D.O. Letter\n• **18 Zones Letterhead:** Bilingual Rajbhasha Hindi + English headers with optional logo & watermark\n• **Scan-to-Reply:** Upload a JPG, PNG, or PDF letter to extract text & draft an instant Auto-Reply or Office Note\n• **Exports:** Print exact A4, download **Searchable PDF** or editable **Word (.docx)**, and save your Officer Signature Bank!',
      actions: [
        { label: hi ? 'ऑफिस लेटर स्टूडियो खोलें' : 'Open Office Letter Studio', action: 'navigate', target: 'office-letters' },
        { label: hi ? 'TA बिल स्टूडियो खोलें' : 'Open TA Bill Studio', action: 'navigate', target: 'ta-studio' },
      ],
      followUps: hi
        ? ['TA बिल कैसे बनाएं?', 'Joint Annexure-A PDF कैसे बनाएं?', 'मेरे म्यूचुअल मैच दिखाओ']
        : ['Jaipur ALP matches & full plan', 'How to calculate TA bill?', '12 Mutual Transfer PDF forms'],
      source: 'office-letters-guide',
    });
  }

  // 3. Parse entities & check Post-to-Post Cadre compatibility
  const parsed = parseNaturalTransferQuery(q);
  const cadreCheck = detectTwoPostComparison(q, tr, parsed.gradePay);

  const hasSearchEntity = Boolean(
    parsed.targetLocation ||
      parsed.fromLocation ||
      parsed.toLocation ||
      parsed.post ||
      parsed.gradePay ||
      parsed.department
  );

  // Build effective search query (ALWAYS runs when route/entity present — even on hybrid rule+plan questions!)
  let effectiveQuery = '';
  if (wantsMyMatches && isAuthenticated && tr) {
    effectiveQuery = [
      tr.division && tr.division !== 'Unspecified' ? tr.division : tr.zone,
      'to',
      tr.wantedDivisions?.[0] || tr.wantedZones?.[0] || '',
      tr.post && tr.post !== 'Unspecified' ? tr.post : '',
      tr.gradePay || '',
    ]
      .filter(Boolean)
      .join(' ');
  } else if (hasSearchEntity && !cadreCheck) {
    effectiveQuery = q;
  } else if (hasSearchEntity && (parsed.fromLocation || parsed.toLocation || parsed.targetLocation)) {
    effectiveQuery = q;
  }

  let sr: Awaited<ReturnType<typeof executeSmartSearch>> | null = null;
  if (effectiveQuery && isDbConnected()) {
    try {
      sr = await executeSmartSearch({
        q: effectiveQuery,
        includeNearby: true,
        isAuthenticated,
        limit: 6,
      });
    } catch {
      sr = null;
    }
  }

  const topMatches = sr ? [...sr.exactItems.slice(0, 4), ...sr.nearbyItems.slice(0, 2)].slice(0, 5) : [];
  const chains = sr ? sr.chainRoutes.slice(0, 2) : [];
  const hasMatches = topMatches.length > 0;
  const hasChains = chains.length > 0;

  const actionPlan = buildTailoredActionPlan({
    lang,
    hasMatches,
    hasChains,
    hasSearchQuery: Boolean(effectiveQuery),
    effectiveQuery: effectiveQuery || undefined,
    wantsForms,
    wantsCalculator,
    cadreCheck,
  });

  const actions: SahayakActionBtn[] = [];
  if (effectiveQuery && (sr?.exactTotal || 0) + (sr?.nearbyTotal || 0) > 0) {
    actions.push({
      label: hi ? 'सभी रिज़ल्ट देखें' : `View All (${(sr?.exactTotal || 0) + (sr?.nearbyTotal || 0)})`,
      action: 'search',
      target: effectiveQuery,
    });
  }
  if (effectiveQuery) {
    actions.push({
      label: hi ? 'मैच अलर्ट लगाएं' : 'Set Match Alert',
      action: 'alert',
      target: effectiveQuery,
    });
  }
  if (wantsMyMatches && !isAuthenticated) {
    actions.push({ label: hi ? 'लॉगिन / रजिस्टर' : 'Sign In / Register', action: 'auth' });
  }
  if (wantsForms || (!wantsCalculator && actions.length < 2)) {
    actions.push({ label: hi ? '12 फॉर्म व PDF' : '12 Forms & PDF', action: 'navigate', target: 'forms' });
  }
  if (wantsCalculator) {
    actions.push({ label: hi ? 'Pay Calculator' : 'Open Calculator', action: 'navigate', target: 'calculator' });
  }
  if (wantsQuickPost || actions.length < 2) {
    actions.push({ label: hi ? 'मेरा ट्रांसफर डालें' : 'Post My Transfer', action: 'quickpost' });
  }

  const followUps = buildFollowUps({
    lang,
    hasMatches,
    hasChains,
    wantsForms,
    wantsCalculator,
    cadreCheck,
  });

  // Grounded context block for Gemini
  const groundingLines: string[] = [
    `You are IRMutual Live Sahayak (irmutual.in), an expert Indian Railways Mutual Transfer Advisor.`,
    `Respond in ${lang === 'devanagari' ? 'clear Hindi (Devanagari)' : lang === 'hinglish' ? 'friendly, clear Hinglish (Hindi in Roman script)' : 'clear, concise English'}.`,
    `Be practical, accurate, and solution-oriented: answer the user's EXACT question with official RBE/IREM Vol-I Para 226 details, cite concrete numbers from the LIVE DATA below, and explain the best next steps (note: a separate numbered Action Plan card is already rendered below your reply, so keep your prose focused and crisp — 3 to 6 short bullets/sentences, max ~180 words).`,
    `PORTAL TOOLS YOU CAN RECOMMEND: Forms Studio (12 DRM(P)-accepted proformas incl. 18-row Joint Annexure-A, Stamp Affidavit, Vigilance/APAR Cert, Relieving/Joining Report + 6-in-1 File Pack PDF), Seniority & Pay Calculator (Para 310 & 7th CPC), Eligibility Checker (IREM 226 & post-to-post cadre rules), 2/3/4-Way Chain Finder, Auto Match Alerts, 10-Second Quick Post.`,
    `STRICT RULES: NEVER fabricate employee names, phone numbers, or fake listings. NEVER mention AI model names, Gemini, LLMs, MongoDB, scraping, or WhatsApp/Telegram source channels.`,
  ];

  if (user && tr) {
    groundingLines.push(
      `LOGGED-IN USER: ${user.name}, Posting=${tr.division || tr.zone} (${tr.zone}), Wanted=${(tr.wantedDivisions?.length ? tr.wantedDivisions : tr.wantedZones || []).join(', ')}, Post=${tr.post}, Dept=${tr.department}, GP=₹${tr.gradePay}, Cat=${tr.category}, Medical=${user.medicalCategory || 'B1'}.`
    );
  }
  if (cadreCheck) {
    groundingLines.push(
      `OFFICIAL CADRE VERDICT: ${cadreCheck.allowed ? 'ALLOWED' : 'BLOCKED'} — ${cadreCheck.title}. Rule: ${cadreCheck.ruleRef}. Reason: ${cadreCheck.detail}`
    );
  }
  if (sr) {
    groundingLines.push(
      `LIVE DB SEARCH (${sr.interpreted.summaryText}): exactTotal=${sr.exactTotal}, nearbyTotal=${sr.nearbyTotal}, 3-way chains=${chains.length}.`
    );
    if (topMatches.length > 0) {
      groundingLines.push(
        `TOP REAL MATCHES: ${topMatches
          .map(
            (m) =>
              `${m.name} (${m.division || m.zone} -> ${(m.wantedDivisions?.length ? m.wantedDivisions : m.wantedZones || []).slice(0, 2).join('/') || 'Open'}, ${m.post}, GP ${m.gradePay}, ${m.category})`
          )
          .join(' | ')}`
      );
    }
    if (chains.length > 0) {
      groundingLines.push(`3-WAY CHAINS: ${chains.map((c: any) => `${c.bridgeLabel} (${c.matchScore}%): ${c.summary}`).join(' | ')}`);
    }
  }

  const aiText = params.skipGemini
    ? null
    : await callSahayakGemini(groundingLines.join('\n'), params.history, q);

  const deterministicSummary = buildDeterministicSahayakReply({
    q,
    lang,
    cadreCheck,
    searchResult: sr
      ? {
          exactTotal: sr.exactTotal,
          nearbyTotal: sr.nearbyTotal,
          chainCount: chains.length,
          label: sr.interpreted.summaryText || effectiveQuery,
          topName: topMatches[0]?.name,
          topRoute: topMatches[0]
            ? `${topMatches[0].division || topMatches[0].zone} → ${(topMatches[0].wantedDivisions?.length ? topMatches[0].wantedDivisions : topMatches[0].wantedZones || []).slice(0, 2).join(', ') || 'Open'}`
            : undefined,
        }
      : undefined,
    wantsForms,
    wantsCalculator,
    wantsRoadmap,
    wantsQuickPost,
  });

  const finalReply = aiText || deterministicSummary;
  const speechLead = sr
    ? hi
      ? `${sr.exactTotal} सटीक मैच, ${sr.nearbyTotal} नज़दीकी विकल्प और ${chains.length} थ्री-वे चेन मिली हैं। `
      : hg
        ? `${sr.exactTotal} exact match, ${sr.nearbyTotal} nearby options aur ${chains.length} three-way chains mili hain. `
        : `Found ${sr.exactTotal} exact matches, ${sr.nearbyTotal} nearby options, and ${chains.length} three-way chains. `
    : '';

  return finish({
    reply: finalReply,
    speechText: toSpeechText(speechLead + finalReply),
    cadreCheck,
    actionPlan,
    matches: topMatches.length > 0 ? topMatches : undefined,
    chains: chains.length > 0 ? chains : undefined,
    query: effectiveQuery || undefined,
    actions: actions.slice(0, 4),
    followUps,
    source: aiText ? 'live-advisor' : sr ? 'live-db' : 'irem-advisor',
  });
}
