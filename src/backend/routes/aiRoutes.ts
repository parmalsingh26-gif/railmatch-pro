import express, { Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { authenticateJWT, optionalAuth, requireAdmin, type AuthRequest } from '../middlewares/auth';
import { aiChatSchema, coverLetterSchema } from '../utils/validations';
import { TransferRequest } from '../models/TransferRequest';
import { CommunityPost } from '../models/CommunityPost';
import { User } from '../models/User';
import { isDbConnected } from '../config/db';
import { ENV } from '../config/env';
import { buildSahayakResponse } from '../services/sahayakAdvisorService';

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

// POST /api/ai/chat — Advanced Grounded Live Voice & Chat Advisor (IRMutual Live Sahayak)
router.post('/chat', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { message, history } = aiChatSchema.parse(req.body);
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

    const payload = await buildSahayakResponse({
      message,
      history,
      user,
      transferRequest: tr,
      isAuthenticated,
    });
    return res.json(payload);
  } catch {
    return res.json({
      reply: ruleBasedFallbackAnswer(String(req.body?.message || '')),
      speechText: 'Here are the official Indian Railways mutual transfer guidelines.',
      actions: [
        { label: 'Open Forms & PDF', action: 'navigate', target: 'forms' },
        { label: 'Open Directory', action: 'navigate', target: 'search' },
      ],
      followUps: ['Jaipur ALP matches & full plan', 'Full 8-step HRMS process & PDFs'],
      source: 'fallback',
      responseMs: 5,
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
