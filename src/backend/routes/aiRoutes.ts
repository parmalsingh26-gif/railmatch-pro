import express, { Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { authenticateJWT, optionalAuth, requireAdmin, type AuthRequest } from '../middlewares/auth';
import { aiChatSchema, coverLetterSchema } from '../utils/validations';
import { TransferRequest } from '../models/TransferRequest';
import { CommunityPost } from '../models/CommunityPost';
import { User } from '../models/User';
import { executeSmartSearch, parseNaturalTransferQuery } from '../services/smartSearchService';
import { isDbConnected } from '../config/db';
import { cache } from '../services/cacheService';
import { ENV } from '../config/env';

const router = express.Router();
const GEMINI_MODEL = 'gemini-3.5-flash-lite';

const RAILWAY_SYSTEM_PROMPT = `You are a concise, authoritative Indian Railways Mutual Transfer Rule Guide Assistant.
Cover IREM Vol-I Para 226, RBE circulars (131/2017, 22/2018, 08/2019, 134/2007, 21/2014, 10/2018, 203/2019, 05/2019, 23/2010), bottom seniority, reservation roster protection, medical standards (IRMM Vol-I A1-C2), reversion for promotees without DR qualification, probation, vigilance/D&AR clearance, quarters vacation, and HRMS mutual transfer workflow.
Respond professionally in the same language the user writes (English or Hindi). Never mention internal models, API keys, or backend infrastructure.`;

function ruleBasedFallbackAnswer(question: string): string {
  const q = question.toLowerCase();
  if (q.includes('seniority') || q.includes('वरिष्ठ')) {
    return '**Bottom Seniority Rule (IREM Vol-I Para 226 & RBE 131/2017):**\nOn mutual transfer, both employees take the seniority of the junior-most among the two in the receiving unit. Withdrawal or backtracking after mutual consent and issue of transfer orders is strictly prohibited (RBE 08/2019).';
  }
  if (q.includes('sc') || q.includes('st') || q.includes('obc') || q.includes('category') || q.includes('roster')) {
    return '**Reservation Roster Rules (RBE 131/2017 & 22/2018):**\nTo protect reservation rosters, mutual transfers normally take place within the same category (UR↔UR, OBC↔OBC, SC↔SC, ST↔ST). Exception: an SC/ST employee recruited on own merit against an UR vacancy ("Appointed Against UR") may exchange with an UR employee.';
  }
  if (q.includes('revert') || q.includes('reversion') || q.includes('promotee') || q.includes('iti')) {
    return '**Promotee Reversion Rule (RBE 134/2007 & 21/2014):**\nWhere a Promotee and a Direct Recruit (RRB/RRC) in the same Grade Pay seek mutual transfer and the Promotee lacks the prescribed Direct Recruitment qualification (ITI / Diploma / B.Tech / Act Apprentice), the Promotee must furnish written consent to revert to the initial recruitment Grade Pay.';
  }
  if (q.includes('medical') || q.includes('a1') || q.includes('b1') || q.includes('c1')) {
    return '**Medical Standards (IRMM Vol-I):**\nHierarchy: A1 > A2 > A3 > B1 > B2 > C1 > C2. An employee with a higher medical classification may join a lower medical post (e.g., A1 → B1), but not vice versa (B1 → A1 is restricted). Fresh PME may be required by the receiving division.';
  }
  if (q.includes('document') || q.includes('noc') || q.includes('form') || q.includes('hrms')) {
    return '**Required Documents & HRMS Workflow:**\n1. Mutual Transfer Application on HRMS (both employees)\n2. Joint Consent Declaration (bottom seniority & no-withdrawal)\n3. Service Record, Pay Slip & Initial Appointment Letter\n4. Educational Qualification & Caste Certificate (if applicable)\n5. Medical Fitness / PME & Quarters Vacation NOC\n6. Vigilance & D&AR Clearance\n\nWorkflow: HRMS Submit → Supervisor Forwarding → Parent DRM(P) NOC → Accepting DRM(P) NOC → Final Order.';
  }
  if (q.includes('probation') || q.includes('sport') || q.includes('culture') || q.includes('cg')) {
    return '**Probation & Special Quota Rules:**\n• **Probation:** Minimum 2-year probation period must normally be completed.\n• **Sports/Cultural Quota (RBE 10/2018):** Minimum 5 years of service and GM approval required.\n• **Compassionate Ground (CG):** Confirm completion of mandatory training, probation, and division lock-in policy.';
  }
  return 'I can assist you with official Indian Railways Mutual Transfer guidelines (IREM Vol-I Para 226). Select or ask about:\n• **Bottom Seniority Rule (RBE 131/2017)**\n• **SC/ST/OBC Reservation Roster**\n• **Promotee Reversion & Qualification Rules**\n• **Medical Standards (IRMM Vol-I A1–C2)**\n• **Required Documents & HRMS NOC Workflow**\n• **Probation & Special Quota Policies**';
}

function buildTemplateLetter(params: {
  name: string;
  hrmsId: string;
  dept: string;
  post: string;
  gradePay: string;
  zone: string;
  division: string;
  station: string;
  partnerName: string;
  partnerHrmsId: string;
  partnerZone: string;
  partnerDivision: string;
  partnerStation: string;
  partnerPost: string;
  language: 'en' | 'hi';
}): string {
  const dateStr = new Date().toLocaleDateString('en-IN');
  if (params.language === 'hi') {
    return `दिनांक: ${dateStr}

सेवा में,
मंडल रेल प्रबंधक (कार्मिक) / DRM (P),
${params.division} मंडल, ${params.zone}

विषय: पारस्परिक स्थानांतरण (Mutual Transfer) हेतु आवेदन — IREM Vol-I Para 226 के अंतर्गत।

महोदय/महोदया,

सविनय निवेदन है कि मैं ${params.name} (HRMS ID: ${params.hrmsId}), वर्तमान में ${params.dept} विभाग में ${params.post} (वेतनमान GP ₹${params.gradePay}) के पद पर ${params.station}, ${params.division} मंडल, ${params.zone} में कार्यरत हूँ।

मैं श्री/सुश्री ${params.partnerName} (HRMS ID: ${params.partnerHrmsId}), ${params.partnerPost}, ${params.partnerStation}, ${params.partnerDivision} मंडल, ${params.partnerZone} के साथ स्वेच्छा से पारस्परिक स्थानांतरण (Mutual Transfer) हेतु इच्छुक हूँ।

मैं घोषणा करता/करती हूँ कि:
1. यह आवेदन दोनों पक्षों की आपसी सहमति से दिया गया है।
2. मैं रेलवे बोर्ड के परिपत्र RBE 131/2017 एवं 08/2019 के अनुसार नवीन मंडल में सबसे निचली वरिष्ठता (Bottom Seniority) स्वीकार करूँगा/करूँगी।
3. स्थानांतरण आदेश जारी होने के बाद मैं किसी भी स्थिति में आवेदन वापस नहीं लूँगा/लूँगी।
4. इस स्थानांतरण से रेलवे प्रशासन पर कोई अतिरिक्त वित्तीय भार नहीं पड़ेगा।

अतः आपसे अनुरोध है कि मेरे पारस्परिक स्थानांतरण आवेदन को आगे की कार्यवाही हेतु स्वीकृत करने की कृपा करें।

भवदीय,
नाम: ${params.name}
HRMS ID: ${params.hrmsId}
पदनाम: ${params.post} (GP ₹${params.gradePay})
स्टेशन/मंडल: ${params.station}, ${params.division}
हस्ताक्षर: ___________________`;
  }

  return `Date: ${dateStr}

To,
The Divisional Railway Manager (Personnel),
${params.division} Division, ${params.zone}

Through: Proper Channel (Immediate Supervisor / Branch Officer)

Subject: Application for Inter-Railway / Inter-Division Mutual Transfer under IREM Vol-I Para 226.

Respected Sir/Madam,

I, ${params.name} (HRMS ID: ${params.hrmsId}), presently working as ${params.post} in ${params.dept} Department (GP ₹${params.gradePay}) at ${params.station}, ${params.division} Division, ${params.zone}, respectfully submit this application seeking mutual transfer with:

Partner Details:
- Name: ${params.partnerName}
- HRMS ID: ${params.partnerHrmsId}
- Designation: ${params.partnerPost}
- Present Posting: ${params.partnerStation}, ${params.partnerDivision} Division, ${params.partnerZone}

Undertaking & Declaration (RBE No. 131/2017 & 08/2019):
1. Both employees have mutually and voluntarily consented to this exchange transfer.
2. I unconditionally accept bottom seniority in the receiving seniority unit (seniority of the junior-most among the two employees, as per extant Railway Board guidelines).
3. I understand that withdrawal/backtracking after mutual consent and issue of transfer orders is strictly prohibited under RBE No. 08/2019.
4. No transfer grant, TA, or joining time expenditure will be claimed from Railway Administration.
5. Necessary declarations regarding Vigilance/D&AR clearance, educational qualifications, and railway quarters vacation will be furnished as required.

I kindly request early verification of my service records and issuance of No Objection Certificate (NOC) for onward processing via HRMS.

Yours faithfully,

Signature: ___________________
Name: ${params.name}
HRMS ID: ${params.hrmsId}
Post: ${params.post} (GP ₹${params.gradePay})
Station / Division: ${params.station}, ${params.division} (${params.zone})`;
}

// Helper: concise natural speech text (no markdown symbols for Web Speech TTS)
function toSpeechText(raw: string): string {
  return raw
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/[#_`]/g, '')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);
}

// POST /api/ai/chat — Ultra-fast Real-DB Live Voice & Chat Concierge (IRMutual Live Sahayak)
router.post('/chat', optionalAuth, async (req: AuthRequest, res: Response) => {
  const startedAt = Date.now();
  try {
    const { message, history } = aiChatSchema.parse(req.body);
    const q = message.trim();
    const qLower = q.toLowerCase();

    const isHindi =
      /[\u0900-\u097F]/.test(q) ||
      /\b(mujhe|muje|mera|mere|jana|chahiye|dikhao|batao|hai|kya|bhai|mil|milega|kitne|kaun|kaise|lagao|dalo|kardo|bhej|apna|yaha)\b/i.test(q);

    const isAuthenticated = Boolean(req.user?.userId);
    const [user, tr] =
      isAuthenticated && isDbConnected()
        ? await Promise.all([
            User.findById(req.user!.userId)
              .select('name hrmsId category medicalCategory recruitmentType')
              .maxTimeMS(2500)
              .lean(),
            TransferRequest.findOne({ userId: req.user!.userId })
              .sort({ updatedAt: -1 })
              .maxTimeMS(2500)
              .lean(),
          ])
        : [null, null];

    const respond = (payload: {
      reply: string;
      speechText?: string;
      matches?: any[];
      chains?: any[];
      query?: string;
      actions?: Array<{ label: string; action: 'navigate' | 'search' | 'quickpost' | 'alert' | 'auth'; target?: string }>;
      source?: string;
    }) =>
      res.json({
        ...payload,
        speechText: payload.speechText || toSpeechText(payload.reply),
        responseMs: Date.now() - startedAt,
      });

    // 1. Greeting / general intro with live total count
    if (/^(hi|hello|hey|namaste|namaskar|hlo|help|madad|start|salam|ram ram)[!.?\s]*$/i.test(qLower)) {
      let totalLive = cache.get<number>('sahayak:total') || 0;
      if (!totalLive && isDbConnected()) {
        const [a, c] = await Promise.all([
          TransferRequest.countDocuments({ isActive: true }).maxTimeMS(2000),
          CommunityPost.countDocuments({ isActive: true }).maxTimeMS(2000),
        ]);
        totalLive = a + c;
        cache.set('sahayak:total', totalLive, 60_000);
      }
      const greetingReply = isHindi
        ? `नमस्ते${user?.name ? ` ${user.name.split(' ')[0]} जी` : ''}! मैं **IRMutual लाइव सहायक** हूँ। अभी पोर्टल पर **${totalLive > 0 ? totalLive.toLocaleString('en-IN') : '3,500+'} सक्रिय लिस्टिंग** लाइव हैं।\n\nमुझसे बोलकर या लिखकर सीधे पूछें:\n• *"मुझे जयपुर जाना है कोटा से ALP"*\n• *"लखनऊ ट्रैकमैन 1800 दिखाओ"*\n• *"मेरे मैच दिखाओ"*\n• *"SC/ST नियम या Annexure-A PDF"*`
        : `Namaste${user?.name ? ` ${user.name.split(' ')[0]}` : ''}! I am **IRMutual Live Sahayak**, connected directly to **${totalLive > 0 ? totalLive.toLocaleString('en-IN') : '3,500+'} active listings** across all 18 zones.\n\nAsk me by voice or text:\n• *"Jaipur ALP dikhao"*\n• *"Bhavnagar to Jaipur 3-way chain"*\n• *"Show my profile matches"*\n• *"Bottom seniority rule or Annexure-A PDF"*`;

      return respond({
        reply: greetingReply,
        speechText: isHindi
          ? `नमस्ते! मैं आईआर म्यूचुअल लाइव सहायक हूँ। अभी पोर्टल पर ${totalLive || 'हज़ारों'} लिस्टिंग उपलब्ध हैं। बताइए, आपको कहाँ से कहाँ म्यूचुअल ट्रांसफर चाहिए?`
          : `Namaste! I am IRMutual Live Sahayak with ${totalLive || 'thousands of'} live listings. Tell me your route or post to find mutual transfer matches right now.`,
        source: 'live-concierge',
        actions: [
          { label: isHindi ? 'मेरा ट्रांसफर डालें' : 'Post My Transfer', action: 'quickpost' },
          { label: isHindi ? 'फॉर्म व PDF' : 'Forms & PDF', action: 'navigate', target: 'forms' },
          { label: isHindi ? 'डायरेक्टरी देखें' : 'Browse Directory', action: 'navigate', target: 'search' },
        ],
      });
    }

    // 2. Forms / PDF / Annexure-A intent
    if (/(annexure|proforma|pdf|download\s*form|noc\s*form|undertaking|cover\s*letter|format)/i.test(qLower)) {
      return respond({
        reply: isHindi
          ? '**7 आधिकारिक A4 PDF प्रपत्र (English & Hindi)** तैयार हैं:\n1. Joint Annexure-A Proforma\n2. IREM Para 226 Undertaking\n3. RBE 107/2007 Reversion Consent\n4. 3-Way Chain Joint Application\n5. NOC / Vigilance Clearance Request\n6. Quarter Surrender Undertaking\n7. Spouse / PwBD Priority Letter\n\nनीचे बटन दबाकर सीधे प्रिंट या PDF सेव करें।'
          : '**7 Official A4 PDF Proformas (English & Hindi)** are ready to generate and print:\n1. Joint Annexure-A Proforma\n2. IREM Para 226 Undertaking\n3. RBE 107/2007 Reversion Consent\n4. 3-Way Chain Joint Application\n5. NOC / Vigilance Clearance Request\n6. Quarter Surrender Undertaking\n7. Spouse / PwBD Priority Letter',
        speechText: isHindi
          ? 'सभी सात आधिकारिक ए-4 पीडीएफ फॉर्म हिंदी और इंग्लिश में तैयार हैं। फॉर्म स्टूडियो खोलकर एक क्लिक में डाउनलोड करें।'
          : 'All 7 official A4 PDF forms including Annexure-A and 3-Way Chain application are ready in English and Hindi inside Forms Studio.',
        source: 'forms-guide',
        actions: [{ label: isHindi ? 'फॉर्म व PDF स्टूडियो खोलें' : 'Open Forms & PDF Studio', action: 'navigate', target: 'forms' }],
      });
    }

    // 3. Post / Upload my data intent
    if (/(post\s*kar|upload|apna\s*data|data\s*dal|add\s*my|list\s*my|mera\s*post|register\s*transfer|form\s*bhar)/i.test(qLower)) {
      return respond({
        reply: isHindi
          ? 'आप अपना म्यूचुअल ट्रांसफर **सिर्फ 10 सेकंड में** डाल सकते हैं! अपना पुराना मैसेज सीधे पेस्ट करें — नाम, ज़ोन, मंडल, पद और ग्रेड पे अपने-आप भर जाएंगे और तुरंत लाइव मैच व 3-वे चेन दिख जाएंगी।'
          : 'Publish your mutual transfer in **10 seconds**! Paste your existing bio-data text to auto-fill all fields, instantly unlock live matches & 3-way chains, and download a shareable poster PNG.',
        speechText: isHindi
          ? 'आप दस सेकंड में अपना ट्रांसफर डाल सकते हैं। नीचे पोस्ट बटन दबाकर अपना मैसेज पेस्ट करें।'
          : 'You can post your mutual transfer in 10 seconds. Tap Post My Transfer below to paste your bio-data and see instant matches.',
        source: 'quickpost-guide',
        actions: [{ label: isHindi ? 'अभी ट्रांसफर डालें' : 'Post My Transfer Now', action: 'quickpost' }],
      });
    }

    // 4. "My matches" personalized route intent
    if (/(mera|mere|my)\s*(match|route|chain|partner|transfer)|mere liye|for me/i.test(qLower)) {
      if (!isAuthenticated || !tr) {
        return respond({
          reply: isHindi
            ? 'आपके पर्सनल मैच दिखाने के लिए अपना रूट बोलें जैसे *"कोटा से जयपुर ALP"*, या 10 सेकंड में अपना ट्रांसफर डालकर / लॉगिन करके तुरंत मैच अनलॉक करें!'
            : 'To show personalized matches, tell me your route like *"Kota to Jaipur ALP"*, or post your transfer / sign in to unlock verified matches and live chat!',
          source: 'auth-prompt',
          actions: [
            { label: isHindi ? 'मेरा ट्रांसफर डालें' : 'Post My Transfer', action: 'quickpost' },
            { label: isHindi ? 'लॉगिन / रजिस्टर' : 'Sign In / Register', action: 'auth' },
          ],
        });
      }

      const personalQuery = [
        tr.division && tr.division !== 'Unspecified' ? tr.division : tr.zone,
        'to',
        tr.wantedDivisions?.[0] || tr.wantedZones?.[0] || '',
        tr.post && tr.post !== 'Unspecified' ? tr.post : '',
        tr.gradePay || '',
      ]
        .filter(Boolean)
        .join(' ');

      const sr = await executeSmartSearch({
        q: personalQuery,
        includeNearby: true,
        isAuthenticated: true,
        limit: 6,
      });

      const topMatches = [...sr.exactItems.slice(0, 4), ...sr.nearbyItems.slice(0, 2)].slice(0, 5);
      const topName = topMatches[0]?.name;
      const reply = isHindi
        ? `आपकी प्रोफ़ाइल (**${tr.division || tr.zone} → ${tr.wantedDivisions?.[0] || tr.wantedZones?.[0] || 'Any'}**, ${tr.post}, GP ₹${tr.gradePay}) के लिए लाइव डेटाबेस चेक किया:\n\n• **${sr.exactTotal}** सटीक मैच\n• **${sr.nearbyTotal}** आस-पास के विकल्प\n• **${sr.chainRoutes.length}** 3-वे चेन रूट` +
          (topName ? `\n\nसबसे बेहतर मैच: **${topName}** (${topMatches[0].division || topMatches[0].zone})` : '')
        : `Checked live listings for your profile (**${tr.division || tr.zone} → ${tr.wantedDivisions?.[0] || tr.wantedZones?.[0] || 'Any'}**, ${tr.post}, GP ₹${tr.gradePay}):\n\n• **${sr.exactTotal}** exact matches\n• **${sr.nearbyTotal}** nearby options\n• **${sr.chainRoutes.length}** 3-way chain routes` +
          (topName ? `\n\nTop pick: **${topName}** (${topMatches[0].division || topMatches[0].zone})` : '');

      return respond({
        reply,
        speechText: isHindi
          ? `आपकी प्रोफ़ाइल के लिए ${sr.exactTotal} सटीक मैच, ${sr.nearbyTotal} आस-पास के विकल्प और ${sr.chainRoutes.length} थ्री-वे चेन मिली हैं।`
          : `Found ${sr.exactTotal} exact matches, ${sr.nearbyTotal} nearby options, and ${sr.chainRoutes.length} three-way chains for your profile.`,
        matches: topMatches,
        chains: sr.chainRoutes.slice(0, 2),
        query: personalQuery,
        source: 'live-db-profile',
        actions: [
          { label: isHindi ? 'सभी मैच खोलें' : 'Open Mutual Matches', action: 'navigate', target: 'matchmaker' },
          { label: isHindi ? 'मैच अलर्ट लगाएं' : 'Set Match Alert', action: 'alert', target: personalQuery },
        ],
      });
    }

    // 5. Rule / IREM / RBE Question vs Live Database Search
    const looksLikeRule =
      /(seniority|वरिष्ठ|sc\/st|\bsc\b|\bst\b|\bobc\b|roster|revert|reversion|promotee|\biti\b|medical|\ba1\b|\bb1\b|\bc1\b|probation|sport|culture|\bcg\b|irem|rbe|cancel|backtrack|vigilance|quarter|spouse|pwbd|rule|niyam|नियम|document|kagaz)/i.test(
        qLower
      );

    const parsed = parseNaturalTransferQuery(q);
    const hasSearchEntity = Boolean(
      parsed.targetLocation ||
        parsed.fromLocation ||
        parsed.toLocation ||
        parsed.post ||
        parsed.gradePay ||
        parsed.department
    );

    if (hasSearchEntity && !looksLikeRule && isDbConnected()) {
      const sr = await executeSmartSearch({
        q,
        includeNearby: true,
        isAuthenticated,
        limit: 6,
      });

      const totalFound = sr.exactTotal + sr.nearbyTotal;
      const topMatches = [...sr.exactItems.slice(0, 4), ...sr.nearbyItems.slice(0, 2)].slice(0, 5);
      const chainCount = sr.chainRoutes.length;

      if (totalFound > 0 || chainCount > 0) {
        const locDesc = sr.interpreted.summaryText || q;
        const first = topMatches[0];
        const reply = isHindi
          ? `**${locDesc}** के लिए अभी लाइव डेटाबेस में मिला:\n• **${sr.exactTotal}** सटीक लिस्टिंग\n• **${sr.nearbyTotal}** आस-पास के विकल्प\n• **${chainCount}** 3-वे चेन रूट` +
            (first
              ? `\n\nटॉप मैच: **${first.name}** — ${first.division || first.zone} → ${(first.wantedDivisions?.length ? first.wantedDivisions : first.wantedZones).slice(0, 2).join(', ') || 'Open'} (${first.post}, GP ₹${first.gradePay})`
              : '')
          : `Live results for **${locDesc}**:\n• **${sr.exactTotal}** exact listings\n• **${sr.nearbyTotal}** nearby options\n• **${chainCount}** 3-way chain routes` +
            (first
              ? `\n\nTop pick: **${first.name}** — ${first.division || first.zone} → ${(first.wantedDivisions?.length ? first.wantedDivisions : first.wantedZones).slice(0, 2).join(', ') || 'Open'} (${first.post}, GP ₹${first.gradePay})`
              : '');

        const speech = isHindi
          ? `${locDesc} के लिए ${sr.exactTotal} सटीक लिस्टिंग, ${sr.nearbyTotal} आस-पास के विकल्प और ${chainCount} थ्री-वे चेन मिली हैं।${first ? ` सबसे पहला मैच ${first.name} का है।` : ''}`
          : `Found ${sr.exactTotal} exact listings, ${sr.nearbyTotal} nearby options, and ${chainCount} three-way chains for ${locDesc}.`;

        return respond({
          reply,
          speechText: speech,
          matches: topMatches,
          chains: sr.chainRoutes.slice(0, 2),
          query: q,
          source: 'live-db',
          actions: [
            { label: isHindi ? 'सभी रिज़ल्ट देखें' : `View All (${totalFound})`, action: 'search', target: q },
            { label: isHindi ? 'मैच अलर्ट लगाएं' : 'Set Match Alert', action: 'alert', target: q },
          ],
        });
      }

      return respond({
        reply: isHindi
          ? `अभी **${sr.interpreted.summaryText || q}** के लिए सीधा मैच उपलब्ध नहीं है।\n\nचिंता न करें — नीचे **मैच अलर्ट** चालू करें या **अपना ट्रांसफर पोस्ट** कर दें। जैसे ही कोई साथी जुड़ेगा, आपको तुरंत सूचना मिल जाएगी!`
          : `No direct match is live right now for **${sr.interpreted.summaryText || q}**.\n\nSet a **Match Alert** below or **Post Your Transfer** — we'll notify you the moment a compatible partner joins!`,
        speechText: isHindi
          ? `अभी इस रूट पर कोई सीधा मैच नहीं है। नीचे बटन दबाकर मैच अलर्ट लगा दें ताकि नया साथी आते ही सूचना मिल जाए।`
          : `No direct match is live for this route right now. Set a Match Alert or post your transfer to get notified automatically.`,
        query: q,
        source: 'live-db-empty',
        actions: [
          { label: isHindi ? 'मैच अलर्ट लगाएं' : 'Set Match Alert', action: 'alert', target: q },
          { label: isHindi ? 'अपना ट्रांसफर डालें' : 'Post My Transfer', action: 'quickpost' },
        ],
      });
    }

    // 6. Instant rule answer (with optional 2.5s Gemini enhancement for long nuanced questions)
    const fastRule = ruleBasedFallbackAnswer(q);
    if (!ENV.GEMINI_API_KEY || q.length <= 35) {
      return respond({
        reply: fastRule,
        source: 'irem-rules',
        actions: [
          { label: isHindi ? 'पात्रता जांचें' : 'Check Eligibility', action: 'navigate', target: 'rules' },
          { label: isHindi ? 'फॉर्म / PDF' : 'Forms & PDF', action: 'navigate', target: 'forms' },
        ],
      });
    }

    const contextStr = user && tr
      ? `\nUser context: ${user.name}, Zone=${tr.zone}, Wanted=${tr.wantedZones.join(', ')}, Dept=${tr.department}, Post=${tr.post}, GP=${tr.gradePay}, Category=${tr.category}, Medical=${user.medicalCategory}.`
      : '';

    const ai = new GoogleGenAI({ apiKey: ENV.GEMINI_API_KEY });
    const chat = ai.chats.create({
      model: GEMINI_MODEL,
      config: { systemInstruction: RAILWAY_SYSTEM_PROMPT + contextStr },
      history: history.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
    });
    const geminiPromise = chat.sendMessage({ message: q }).then((r) => r.text || fastRule);

    const timeoutPromise = new Promise<string>((resolve) =>
      setTimeout(() => resolve(fastRule), 2500)
    );

    const replyText = await Promise.race([geminiPromise, timeoutPromise]);
    return respond({
      reply: replyText,
      source: 'assistant',
      actions: [
        { label: isHindi ? 'डायरेक्टरी खोजें' : 'Search Directory', action: 'navigate', target: 'search' },
        { label: isHindi ? 'फॉर्म / PDF' : 'Forms & PDF', action: 'navigate', target: 'forms' },
      ],
    });
  } catch {
    return res.json({
      reply: ruleBasedFallbackAnswer(String(req.body?.message || '')),
      speechText: 'Here are the official Indian Railways mutual transfer guidelines.',
      responseMs: Date.now() - startedAt,
    });
  }
});

// POST /api/ai/cover-letter - formal application generator
router.post('/cover-letter', authenticateJWT, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const data = coverLetterSchema.parse(req.body);
    const [user, tr] = await Promise.all([
      User.findById(req.user!.userId).lean(),
      TransferRequest.findOne({ userId: req.user!.userId, isActive: true }).lean(),
    ]);

    const templateParams = {
      name: user?.name || req.user!.name || 'Employee',
      hrmsId: user?.hrmsId || req.user!.hrmsId,
      dept: tr?.department || 'Operating (Traffic)',
      post: tr?.post || 'Employee',
      gradePay: tr?.gradePay || '2800',
      zone: tr?.zone || 'Northern Railway',
      division: tr?.division || 'Delhi',
      station: tr?.station || 'NDLS',
      partnerName: data.partnerName || '[Partner Name]',
      partnerHrmsId: data.partnerHrmsId || '[Partner HRMS ID]',
      partnerZone: data.partnerZone || tr?.wantedZones?.[0] || '[Partner Zone]',
      partnerDivision: data.partnerDivision || '[Partner Division]',
      partnerStation: data.partnerStation || '[Partner Station]',
      partnerPost: data.partnerPost || tr?.post || '[Partner Post]',
      language: data.language,
    };

    if (!ENV.GEMINI_API_KEY) {
      return res.json({
        letter: buildTemplateLetter(templateParams),
      });
    }

    const ai = new GoogleGenAI({ apiKey: ENV.GEMINI_API_KEY });
    const prompt = `Generate a formal Indian Railways Mutual Transfer Application letter in ${data.language === 'hi' ? 'formal Hindi' : 'formal English'} addressed to the Divisional Railway Manager (Personnel).
Details:
- Applicant: ${templateParams.name} (HRMS: ${templateParams.hrmsId}), ${templateParams.post}, ${templateParams.dept}, GP ₹${templateParams.gradePay}
- Current Posting: ${templateParams.station}, ${templateParams.division} Division, ${templateParams.zone}
- Partner: ${templateParams.partnerName} (HRMS: ${templateParams.partnerHrmsId}), ${templateParams.partnerPost}, ${templateParams.partnerStation}, ${templateParams.partnerDivision} Division, ${templateParams.partnerZone}

Include IREM Vol-I Para 226, RBE 131/2017 & 08/2019 (bottom seniority, no backtracking, no financial liability, voluntary consent). Output only the letter text.`;

    const result = await ai.models.generateContent({ model: GEMINI_MODEL, contents: prompt });
    return res.json({
      letter: result.text?.trim() || buildTemplateLetter(templateParams),
    });
  } catch (err: any) {
    next(err);
  }
});

// POST /api/ai/parse-chats - ADMIN ONLY server-side WhatsApp/Telegram parser
router.post('/parse-chats', authenticateJWT, requireAdmin, async (req: AuthRequest, res: Response, next: any) => {
  try {
    const rawText = String(req.body?.rawText || '').trim();
    if (!rawText || rawText.length < 10) {
      return res.status(400).json({ message: 'Please paste valid chat text to parse.' });
    }
    if (rawText.length > 50_000) {
      return res.status(400).json({ message: 'Input text exceeds 50,000 character limit.' });
    }

    if (!ENV.GEMINI_API_KEY) {
      return res.status(503).json({
        message: 'GEMINI_API_KEY is not configured on the server. Set it in .env to enable AI bulk chat parsing.',
      });
    }

    const ai = new GoogleGenAI({ apiKey: ENV.GEMINI_API_KEY });
    const prompt = `Extract Indian Railways mutual transfer requests from the unstructured chat text below.
Return ONLY a valid JSON array of objects (no markdown fences, no commentary).
Each object fields: name, hrmsId (optional), mobile (optional), zone, division, station, department, post, gradePay (numeric string like "4200"), category ("UR"|"OBC"|"SC"|"ST"|"EWS"), wantedZones (string array), wantedDivisions (string array), wantedStations (string array).

Chat Text:
${rawText}`;

    const response = await ai.models.generateContent({ model: GEMINI_MODEL, contents: prompt });
    let jsonStr = (response.text || '[]').trim();
    jsonStr = jsonStr.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) {
      return res.status(422).json({ message: 'AI response was not a valid JSON array.' });
    }
    return res.json({ requests: parsed });
  } catch (err: any) {
    next(err);
  }
});

export default router;
