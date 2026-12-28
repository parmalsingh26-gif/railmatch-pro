import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Printer,
  Copy,
  Download,
  Check,
  ShieldCheck,
  GitBranch,
  AlertTriangle,
  Home,
  HeartHandshake,
  Scale,
  FileCheck2,
  ScrollText,
  BadgeCheck,
  LogOut,
  LogIn,
  ArrowRight,
  FolderArchive,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../context/UserContext';
import { escapeHtml, openPrintableDocument } from '../lib/api';
import { cn } from '../lib/cn';
import type { TransferCardData } from './TransferCard';

type DocId =
  | 'joint_annexure_a'
  | 'para226_undertaking'
  | 'stamp_affidavit'
  | 'office_vigilance_cert'
  | 'reversion_consent'
  | 'chain_3way'
  | 'noc_vigilance'
  | 'quarter_undertaking'
  | 'relieving_request'
  | 'joining_report'
  | 'spouse_pwbd'
  | 'oneway_irrt';

interface EmpFields {
  name: string;
  fatherName: string;
  hrmsId: string;
  pfNumber: string;
  billUnit: string;
  depotOffice: string;
  post: string;
  department: string;
  gradePay: string;
  payLevel: string;
  basicPay: string;
  category: string;
  appointedAgainst: string;
  zone: string;
  division: string;
  station: string;
  doa: string;
  dop: string;
  dob: string;
  medicalCat: string;
  mobile: string;
  qualification: string;
  recruitmentMode: string;
  darStatus: string;
  aparSummary: string;
  probationStatus: string;
  quarterNo: string;
  relievingOrderNo: string;
}

const DOC_LIST: Array<{
  id: DocId;
  title: string;
  titleHi: string;
  ref: string;
  desc: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  {
    id: 'joint_annexure_a',
    title: 'Joint Annexure-A (Proforma-D)',
    titleHi: 'संयुक्त अनुलग्नक-A (Proforma-D)',
    ref: 'Rule 230 / Para 226',
    desc: 'Authentic 18-row DRM-to-DRM Mutual Transfer proforma with Bill Unit, Basic Pay, DOP, Roster, D&AR/APAR, photo boxes & Sr. DPO seal block.',
    icon: FileText,
  },
  {
    id: 'stamp_affidavit',
    title: 'Stamp Paper Affidavit (Notary)',
    titleHi: 'स्टाम्प पेपर शपथ-पत्र (₹10/₹100 Notary)',
    ref: 'Para 310 IREM',
    desc: 'Non-judicial stamp paper affidavit format: voluntary consent, bottom seniority, zero TA/DA/joining time, refresher course & notary seal.',
    icon: ScrollText,
  },
  {
    id: 'para226_undertaking',
    title: 'Bottom Seniority & No-Backtrack',
    titleHi: 'बॉटम सीनियरिटी व अपरिवर्तनीय घोषणा',
    ref: 'RBE 08/2019',
    desc: 'Mandatory irrevocable undertaking accepting bottom seniority and agreeing not to withdraw once order is issued.',
    icon: Scale,
  },
  {
    id: 'office_vigilance_cert',
    title: 'Supervisor / Ch. OS Vigilance & APAR Cert.',
    titleHi: 'विजिलेंस, D&AR व 3-वर्षीय APAR प्रमाण-पत्र',
    ref: 'Office Use',
    desc: 'Ready-to-sign Controlling Officer certificate verifying service record, D&AR/Vigilance/SPE clearance & last 3 years APAR grading.',
    icon: BadgeCheck,
  },
  {
    id: 'reversion_consent',
    title: 'Reversion Consent Letter (Promotee)',
    titleHi: 'पदावनति (Reversion) सहमति पत्र',
    ref: 'RBE 134/2007',
    desc: 'Consent for promoted employees lacking DR qualification to revert to initial recruitment Grade Pay / Pay Level.',
    icon: AlertTriangle,
  },
  {
    id: 'chain_3way',
    title: '3-Way Chain Joint Application',
    titleHi: 'त्रि-पक्षीय (3-Way) म्यूचुअल आवेदन',
    ref: 'Para 226 Chain',
    desc: 'Triangular A → B → C → A mutual transfer table with joint undertakings & 3 employee signature blocks.',
    icon: GitBranch,
  },
  {
    id: 'noc_vigilance',
    title: 'NOC / Vigilance / D&AR Request',
    titleHi: 'NOC / सतर्कता / D&AR अनुरोध पत्र',
    ref: 'RBE 203/2019',
    desc: 'Formal employee request to Personnel Branch / Sr. DPO for expeditious Vigilance, SPE & D&AR clearance.',
    icon: ShieldCheck,
  },
  {
    id: 'quarter_undertaking',
    title: 'Quarter Surrender / Vacation',
    titleHi: 'रेलवे आवास समर्पण घोषणा पत्र',
    ref: 'RBE 131/2017',
    desc: 'Undertaking to vacate official Railway quarter before relief or adhere to retention/penal rent norms.',
    icon: Home,
  },
  {
    id: 'relieving_request',
    title: 'Post-NOC Relieving & Handover',
    titleHi: 'NOC उपरांत कार्यमुक्ति (Relieving) आवेदन',
    ref: 'Post-NOC',
    desc: 'Request for prompt relieving after NOC exchange with LPC, Service Sheet, Railway ID & Pass surrender checklist.',
    icon: LogOut,
  },
  {
    id: 'joining_report',
    title: 'New Division Joining Report',
    titleHi: 'नवीन मंडल कार्यभार ग्रहण (Joining) रिपोर्ट',
    ref: 'Joining',
    desc: 'Official joining report proforma for reporting to Sr. DPO / Controlling Officer at the accepting station.',
    icon: LogIn,
  },
  {
    id: 'spouse_pwbd',
    title: 'Spouse Ground / PwBD Priority',
    titleHi: 'पति-पत्नी / दिव्यांगजन प्राथमिकता पत्र',
    ref: 'RBE 23/2010',
    desc: 'Representation requesting priority forwarding on spouse posting ground or PwBD employee protection.',
    icon: HeartHandshake,
  },
  {
    id: 'oneway_irrt',
    title: 'Own-Request One-Way (IRRT / IDRT)',
    titleHi: 'एकतरफा स्थानांतरण (IRRT / IDRT) आवेदन',
    ref: 'RBE 203/2019',
    desc: 'Standard application format for One-Way Inter-Railway / Inter-Division Request Transfer under Para 226.',
    icon: ArrowRight,
  },
];

const EMPTY_EMP: EmpFields = {
  name: '',
  fatherName: '',
  hrmsId: '',
  pfNumber: '',
  billUnit: '',
  depotOffice: '',
  post: '',
  department: '',
  gradePay: '1900',
  payLevel: 'Level 2',
  basicPay: '',
  category: 'UR',
  appointedAgainst: 'UR',
  zone: '',
  division: '',
  station: '',
  doa: '',
  dop: '',
  dob: '',
  medicalCat: 'A1 / B1',
  mobile: '',
  qualification: '',
  recruitmentMode: 'Direct Recruitment (RRB/RRC)',
  darStatus: 'No D&AR / Vigilance / SPE Case Pending',
  aparSummary: '2023-24: VG | 2024-25: VG | 2025-26: Good',
  probationStatus: 'Completed',
  quarterNo: 'Not Allotted',
  relievingOrderNo: '',
};

function gpToLevel(gp?: string): string {
  const map: Record<string, string> = {
    '1800': 'Level 1',
    '1900': 'Level 2',
    '2000': 'Level 3',
    '2400': 'Level 4',
    '2800': 'Level 5',
    '4200': 'Level 6',
    '4600': 'Level 7',
    '4800': 'Level 8',
    '5400': 'Level 9',
  };
  return map[String(gp || '')] || 'Level —';
}

function buildDocHtml(
  docId: DocId,
  lang: 'en' | 'hi',
  a: EmpFields,
  b: EmpFields,
  c: EmpFields,
  todayStr: string
): string {
  const v = (val: string, fallback = '________________') => escapeHtml((val || '').trim() || fallback);

  if (docId === 'joint_annexure_a') {
    const heading =
      lang === 'hi'
        ? 'भारतीय रेल — अनुलग्नक-A / Proforma-D (पारस्परिक स्थानांतरण संयुक्त आवेदन)'
        : 'INDIAN RAILWAYS — ANNEXURE-A / PROFORMA-D (JOINT MUTUAL TRANSFER APPLICATION)';
    const typeLabel =
      a.zone && b.zone && a.zone !== b.zone
        ? 'Inter-Railway Mutual Transfer (IRMT)'
        : 'Inter-Division Mutual Transfer (IDMT)';
    return `
      <div class="gov-header">
        <h1>${heading}</h1>
        <div class="sub">Rule 230 IREC Vol-I • Para 226 &amp; Para 310 IREM Vol-I • RBE 131/2017, 22/2018 &amp; 08/2019</div>
      </div>
      <div class="to-block">
        <strong>${lang === 'hi' ? 'सेवा में,' : 'To,'}</strong><br/>
        ${lang === 'hi' ? 'वरिष्ठ मंडल कार्मिक अधिकारी (Sr. DPO),' : 'The Senior Divisional Personnel Officer (Sr. DPO),'}<br/>
        ${v(a.division)} Division, ${v(a.zone)}<br/>
        <em>(${lang === 'hi' ? 'उचित माध्यम से — नियंत्रक अधिकारी / शाखा अधिकारी द्वारा अग्रेषित' : 'Through Proper Channel — Controlling Officer / Branch Officer'})</em>
      </div>
      <div class="photo-row">
        <div class="photo-box">Paste Passport Photo<br/><strong>Employee A</strong><br/>(Self-Attested)</div>
        <div style="flex:1; font-size:11px; padding:6px 10px; line-height:1.5;">
          <strong>Date:</strong> ${todayStr}<br/>
          <strong>Category:</strong> ${typeLabel}<br/>
          <strong>Controlling Office A:</strong> ${v(a.depotOffice)}<br/>
          <strong>Controlling Office B:</strong> ${v(b.depotOffice)}
        </div>
        <div class="photo-box">Paste Passport Photo<br/><strong>Employee B</strong><br/>(Self-Attested)</div>
      </div>
      <table class="proforma-table">
        <thead>
          <tr>
            <th style="width:32%">Particulars / विवरण</th>
            <th style="width:34%">Employee A (Applicant 1)</th>
            <th style="width:34%">Employee B (Partner 2)</th>
          </tr>
        </thead>
        <tbody>
          <tr><td><strong>1. Full Name / पूरा नाम</strong></td><td>${v(a.name)}</td><td>${v(b.name)}</td></tr>
          <tr><td><strong>2. Father&apos;s / Husband&apos;s Name</strong></td><td>${v(a.fatherName)}</td><td>${v(b.fatherName)}</td></tr>
          <tr><td><strong>3. HRMS ID / PF No.</strong></td><td>${v(a.hrmsId)} / ${v(a.pfNumber)}</td><td>${v(b.hrmsId)} / ${v(b.pfNumber)}</td></tr>
          <tr><td><strong>4. Bill Unit No. / Depot</strong></td><td>BU: ${v(a.billUnit)} | ${v(a.depotOffice)}</td><td>BU: ${v(b.billUnit)} | ${v(b.depotOffice)}</td></tr>
          <tr><td><strong>5. Designation / Post &amp; Dept.</strong></td><td>${v(a.post)} (${v(a.department)})</td><td>${v(b.post)} (${v(b.department)})</td></tr>
          <tr><td><strong>6. Pay Level / GP / Basic Pay</strong></td><td>${v(a.payLevel)} (GP ₹${v(a.gradePay)})<br/>Basic: ₹${v(a.basicPay)}</td><td>${v(b.payLevel)} (GP ₹${v(b.gradePay)})<br/>Basic: ₹${v(b.basicPay)}</td></tr>
          <tr><td><strong>7. Present Zone / Div / Station</strong></td><td>${v(a.zone)}<br/>${v(a.division)} Div (${v(a.station)})</td><td>${v(b.zone)}<br/>${v(b.division)} Div (${v(b.station)})</td></tr>
          <tr><td><strong>8. Community / Roster Category</strong></td><td>${v(a.category)}</td><td>${v(b.category)}</td></tr>
          <tr><td><strong>9. Appointed Against (Merit/Quota)</strong></td><td>${v(a.appointedAgainst)}</td><td>${v(b.appointedAgainst)}</td></tr>
          <tr><td><strong>10. Mode of Recruitment</strong></td><td>${v(a.recruitmentMode)}</td><td>${v(b.recruitmentMode)}</td></tr>
          <tr><td><strong>11. Date of Birth (DOB)</strong></td><td>${v(a.dob)}</td><td>${v(b.dob)}</td></tr>
          <tr><td><strong>12. Date of Appointment (DOA)</strong></td><td>${v(a.doa)}</td><td>${v(b.doa)}</td></tr>
          <tr><td><strong>13. Date of Promotion in Grade (DOP)</strong></td><td>${v(a.dop)}</td><td>${v(b.dop)}</td></tr>
          <tr><td><strong>14. Medical Category (IRMM)</strong></td><td>${v(a.medicalCat)}</td><td>${v(b.medicalCat)}</td></tr>
          <tr><td><strong>15. Educational Qualification</strong></td><td>${v(a.qualification)}</td><td>${v(b.qualification)}</td></tr>
          <tr><td><strong>16. Probation / Bond Status</strong></td><td>${v(a.probationStatus)}</td><td>${v(b.probationStatus)}</td></tr>
          <tr><td><strong>17. D&amp;AR / Vigilance / SPE &amp; APAR</strong></td><td>${v(a.darStatus)}<br/><em>${v(a.aparSummary)}</em></td><td>${v(b.darStatus)}<br/><em>${v(b.aparSummary)}</em></td></tr>
          <tr><td><strong>18. Railway Quarter No. &amp; Mobile</strong></td><td>Qtr: ${v(a.quarterNo)}<br/>Mob: ${v(a.mobile)}</td><td>Qtr: ${v(b.quarterNo)}<br/>Mob: ${v(b.mobile)}</td></tr>
        </tbody>
      </table>
      <div class="box">
        <strong>${lang === 'hi' ? 'संयुक्त घोषणा (Joint Declaration):' : 'JOINT DECLARATION:'}</strong>
        ${
          lang === 'hi'
            ? 'हम दोनों कर्मचारी सत्यनिष्ठा से घोषणा करते हैं कि उपर्युक्त सभी विवरण सत्य हैं। हम Rule 230 IREC Vol-I एवं Para 310 IREM Vol-I के अंतर्गत नवीन यूनिट में बॉटम सीनियरिटी स्वीकार करते हैं, कोई TA/DA या जॉइनिंग टाइम का दावा नहीं करेंगे एवं RBE 08/2019 के अनुसार आदेश जारी होने के बाद आवेदन वापस नहीं लेंगे।'
            : 'We both solemnly declare that all particulars above are true and verified. We accept bottom seniority in the receiving seniority unit under Rule 230 IREC Vol-I & Para 310 IREM Vol-I, waive transfer TA/DA/joining time claims, agree to undergo any required refresher course, and undertake NOT to withdraw/backtrack once the transfer order is issued (RBE 08/2019).'
        }
      </div>
      <div class="sig-grid">
        <div class="sig-cell"><strong>Signature of Employee A</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})</div>
        <div class="sig-cell"><strong>Signature of Employee B</strong><br/>${v(b.name, '')} (${v(b.hrmsId, '')})</div>
      </div>
      <div class="box" style="margin-top:12px;">
        <strong>FOR OFFICIAL USE ONLY — OFFICE VERIFICATION &amp; FORWARDING ENDORSEMENT:</strong><br/>
        Verified from Service Record / HRMS. Spareable subject to relief arrangement. Forwarded for favourable consideration.<br/>
        <div class="sig-grid" style="margin-top:26px;">
          <div class="sig-cell">Immediate Supervisor / Ch. OS<br/>(Seal &amp; Date)</div>
          <div class="sig-cell">Branch Officer / DME / DEN / DOM<br/>(Seal &amp; Date)</div>
          <div class="sig-cell">Sr. DPO / DPO / APO<br/>(Seal &amp; Date)</div>
        </div>
      </div>
    `;
  }

  if (docId === 'stamp_affidavit') {
    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'शपथ-पत्र (₹10 / ₹100 नॉन-ज्यूडिशियल स्टाम्प पेपर प्रारूप)' : 'AFFIDAVIT FOR MUTUAL TRANSFER (₹10 / ₹100 Non-Judicial Stamp Paper Format)'}</h1>
        <div class="sub">Before Executive Magistrate / Notary Public • Rule 230 IREC Vol-I &amp; Para 310 IREM Vol-I</div>
      </div>
      <p style="font-size:11px; text-align:center; color:#555;"><em>[Print on ₹10 or ₹100 Non-Judicial Stamp Paper as prescribed by your Division and get Notarized]</em></p>
      <p>I, <strong>${v(a.name)}</strong>, S/o / W/o <strong>${v(a.fatherName)}</strong>, HRMS ID: <strong>${v(a.hrmsId)}</strong>, PF No.: <strong>${v(a.pfNumber)}</strong>, working as <strong>${v(a.post)}</strong> in <strong>${v(a.department)}</strong> Department (${v(a.payLevel)}, GP ₹${v(a.gradePay)}, Basic ₹${v(a.basicPay)}), posted at <strong>${v(a.station)}, ${v(a.division)} Division, ${v(a.zone)}</strong>, do hereby solemnly affirm and declare on oath as under:</p>
      <ol style="line-height:1.8;">
        <li>That I have voluntarily, unconditionally, and without any coercion or monetary consideration agreed to seek <strong>Mutual Exchange Transfer</strong> with Shri/Smt. <strong>${v(b.name)}</strong> (HRMS ID: <strong>${v(b.hrmsId)}</strong>), ${v(b.post)} (${v(b.department)}, ${v(b.payLevel)}, GP ₹${v(b.gradePay)}), posted at ${v(b.station)}, ${v(b.division)} Division, ${v(b.zone)}.</li>
        <li>That I accept to take <strong>bottom seniority / junior-most seniority</strong> between the two of us in the new seniority unit under <strong>Rule 230 IREC Vol-I and Para 310 of IREM Vol-I</strong>.</li>
        <li>That since this transfer is purely on my own request on a mutual basis, I shall <strong>NOT claim Transfer Grant, TA/DA, Composite Transfer Grant, or Joining Time</strong> from the Railway Administration.</li>
        <li>That I am willing to undergo any mandatory <strong>refresher course, competency training, or Periodical Medical Examination (PME)</strong> required in the receiving division/zone.</li>
        <li>That under <strong>Railway Board Circular RBE No. 08/2019</strong>, I undertake <strong>NOT to withdraw or backtrack</strong> my willingness once the mutual transfer request is approved / order is issued.</li>
        <li>That no D&amp;AR major/minor penalty, Vigilance, SPE, or criminal proceeding is pending against me as on date.</li>
      </ol>
      <div class="box">
        <strong>VERIFICATION:</strong> Verified at <strong>${v(a.division)}</strong> on this date <strong>${todayStr}</strong> that the contents of paragraphs 1 to 6 above are true and correct to the best of my knowledge and belief and nothing material has been concealed therefrom.
      </div>
      <div class="sig-grid" style="margin-top:38px;">
        <div class="sig-cell"><strong>DEPONENT (Signature)</strong><br/>${v(a.name, '')}<br/>HRMS: ${v(a.hrmsId, '')} | Mob: ${v(a.mobile, '')}</div>
        <div class="sig-cell"><strong>Notary Public / Magistrate</strong><br/>(Round Seal, Registration No. &amp; Date)</div>
      </div>
    `;
  }

  if (docId === 'office_vigilance_cert') {
    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'सेवा विवरण, सतर्कता, D&AR एवं 3-वर्षीय APAR सत्यापन प्रमाण-पत्र' : 'SERVICE RECORD, VIGILANCE, D&AR & 3-YEAR APAR CLEARANCE CERTIFICATE'}</h1>
        <div class="sub">To be filled &amp; signed by Immediate Supervisor / Ch. OS / Branch Officer</div>
      </div>
      <div class="to-block"><strong>Office of:</strong> ${v(a.depotOffice)}, ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr} | <strong>Ref. Letter No.:</strong> ________________________</div>
      <p>Certified with reference to the service record / HRMS profile of Shri/Smt. <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>, PF No.: <strong>${v(a.pfNumber)}</strong>, Bill Unit: <strong>${v(a.billUnit)}</strong>), working as <strong>${v(a.post)}</strong> (${v(a.payLevel)}, GP ₹${v(a.gradePay)}) at ${v(a.station)}:</p>
      <table class="proforma-table">
        <tbody>
          <tr><td style="width:45%"><strong>1. Date of Appointment / Promotion</strong></td><td>DOA: ${v(a.doa)} | DOP: ${v(a.dop)}</td></tr>
          <tr><td><strong>2. Community &amp; Appointed Against</strong></td><td>Community: ${v(a.category)} | Against: ${v(a.appointedAgainst)}</td></tr>
          <tr><td><strong>3. Probation / Bond / Service Lock-in</strong></td><td>${v(a.probationStatus)}</td></tr>
          <tr><td><strong>4. D&amp;AR Case Pending (Major/Minor)</strong></td><td>${v(a.darStatus)}</td></tr>
          <tr><td><strong>5. Vigilance / SPE / Criminal Case</strong></td><td>NIL / Clear as per office record</td></tr>
          <tr><td><strong>6. Last 3 Years APAR Grading Summary</strong></td><td>${v(a.aparSummary)}</td></tr>
          <tr><td><strong>7. Railway Quarter Occupation</strong></td><td>${v(a.quarterNo)}</td></tr>
          <tr><td><strong>8. Recommendation</strong></td><td>&#9744; Spareable Immediately &nbsp; &#9744; Subject to Reliever</td></tr>
        </tbody>
      </table>
      <div class="sig-grid" style="margin-top:42px;">
        <div class="sig-cell"><strong>Ch. OS / Office Superintendent</strong><br/>(Service Record Verified)</div>
        <div class="sig-cell"><strong>Immediate Supervisor (SSE/SS/CLI)</strong><br/>(Seal &amp; Date)</div>
        <div class="sig-cell"><strong>Branch Officer / DRM (P)</strong><br/>(Countersigned &amp; Seal)</div>
      </div>
    `;
  }

  if (docId === 'relieving_request') {
    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'NOC उपरांत कार्यमुक्ति (RELIEVING) एवं चार्ज हैंडओवर आवेदन' : 'APPLICATION FOR RELIEVING ORDER & DUTY HANDOVER (POST-NOC)'}</h1>
        <div class="sub">Under Railway Board Prompt-Relieving Guidelines on Mutual Transfer</div>
      </div>
      <div class="to-block"><strong>To,</strong> The Controlling Officer / Sr. DPO, ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr}</div>
      <div class="subject">Subject: Request for Early Relieving on Approved Mutual Transfer (Order / NOC No.: ${v(a.relievingOrderNo)}).</div>
      <p>Respected Sir/Madam,</p>
      <p>With reference to the approved Mutual Transfer Order / NOC No. <strong>${v(a.relievingOrderNo)}</strong> issued for mutual exchange between myself, <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>, ${v(a.post)}, ${v(a.payLevel)}) and <strong>${v(b.name)}</strong> (HRMS ID: <strong>${v(b.hrmsId)}</strong>) of <strong>${v(b.division)} Division, ${v(b.zone)}</strong>, I humbly request that I may be relieved at the earliest to report to my new posting.</p>
      <div class="box">
        <strong>Relieving Clearance Checklist Attached:</strong><br/>
        &#9744; Certified Last Pay Certificate (LPC) &amp; Service Sheet Extract<br/>
        &#9744; Railway Identity Card / Metal Pass / PTO Surrender Status<br/>
        &#9744; Railway Quarter Vacation / No-Dues Certificate (Qtr: ${v(a.quarterNo)})<br/>
        &#9744; Charge / Tools / Store Handover Report<br/>
        &#9744; HRMS Relieving Request Submitted
      </div>
      <div class="sig-grid" style="margin-top:40px;">
        <div class="sig-cell">Immediate Supervisor Remark &amp; Seal</div>
        <div class="sig-cell"><strong>Applicant Signature</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})<br/>Mob: ${v(a.mobile, '')}</div>
      </div>
    `;
  }

  if (docId === 'joining_report') {
    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'नवीन मंडल / स्टेशन कार्यभार ग्रहण (JOINING) रिपोर्ट' : 'JOINING REPORT ON MUTUAL TRANSFER — ACCEPTING DIVISION'}</h1>
        <div class="sub">Rule 230 IREC Vol-I • Para 226 &amp; Para 310 IREM Vol-I</div>
      </div>
      <div class="to-block"><strong>To,</strong> The Sr. DPO / Controlling Officer,<br/>${v(b.division)} Division, ${v(b.zone)}<br/><strong>Date &amp; Time of Reporting:</strong> ${todayStr} (Forenoon / Afternoon)</div>
      <div class="subject">Subject: Joining Report on Inter-Railway / Inter-Division Mutual Transfer.</div>
      <p>Respected Sir/Madam,</p>
      <p>In compliance with Mutual Transfer / Relieving Order No. <strong>${v(a.relievingOrderNo)}</strong> issued by <strong>${v(a.division)} Division, ${v(a.zone)}</strong>, I, <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>, PF No.: <strong>${v(a.pfNumber)}</strong>), hereby report myself for duty on <strong>${todayStr}</strong> at <strong>${v(b.division)} Division, ${v(b.zone)}</strong> in place of Shri/Smt. <strong>${v(b.name)}</strong> (HRMS ID: <strong>${v(b.hrmsId)}</strong>).</p>
      <table class="proforma-table">
        <tbody>
          <tr><td style="width:40%"><strong>Post / Department / Pay Level</strong></td><td>${v(a.post)} (${v(a.department)}) • ${v(a.payLevel)} (GP ₹${v(a.gradePay)}, Basic ₹${v(a.basicPay)})</td></tr>
          <tr><td><strong>Previous Unit / Bill Unit</strong></td><td>${v(a.station)}, ${v(a.division)} (${v(a.zone)}) • BU: ${v(a.billUnit)}</td></tr>
          <tr><td><strong>Medical Category &amp; Community</strong></td><td>${v(a.medicalCat)} • ${v(a.category)} (Against: ${v(a.appointedAgainst)})</td></tr>
          <tr><td><strong>Enclosures Submitted</strong></td><td>Relieving Memo, LPC, Service Sheet, Medical Memo, ID Copy, Copy of Joint Order</td></tr>
        </tbody>
      </table>
      <p>It is kindly requested that my joining may be accepted on HRMS and posting order / medical examination memo (if required) be issued.</p>
      <div class="sig-grid" style="margin-top:40px;">
        <div class="sig-cell">Receiving Officer / Personnel Clerk<br/>(Date, Time &amp; Seal)</div>
        <div class="sig-cell"><strong>Employee Signature</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})<br/>Mob: ${v(a.mobile, '')}</div>
      </div>
    `;
  }

  if (docId === 'oneway_irrt') {
    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'एकतरफा स्वैच्छिक स्थानांतरण आवेदन (IRRT / IDRT)' : 'OWN-REQUEST ONE-WAY TRANSFER APPLICATION (IRRT / IDRT)'}</h1>
        <div class="sub">Under IREM Vol-I Para 226 &amp; Railway Board RBE No. 203/2019 (Online HRMS Priority Registration)</div>
      </div>
      <div class="to-block"><strong>To,</strong> The Sr. DPO, ${v(a.division)} Division, ${v(a.zone)}<br/><em>Through Proper Channel</em> &nbsp;|&nbsp; <strong>Date:</strong> ${todayStr}</div>
      <div class="subject">Subject: Application for Own-Request One-Way Transfer to ${v(b.division)} Division, ${v(b.zone)}.</div>
      <p>Respected Sir/Madam,</p>
      <p>I, <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>, PF No.: <strong>${v(a.pfNumber)}</strong>), working as <strong>${v(a.post)}</strong> in <strong>${v(a.department)}</strong> Department (${v(a.payLevel)}, GP ₹${v(a.gradePay)}, Basic ₹${v(a.basicPay)}) at <strong>${v(a.station)}, ${v(a.division)} Division, ${v(a.zone)}</strong>, respectfully request Own-Request Transfer to <strong>${v(b.division)} Division, ${v(b.zone)}</strong> on genuine family / personal grounds.</p>
      <div class="box">
        <strong>Undertaking:</strong><br/>
        1. I agree to accept <strong>bottom seniority</strong> in the direct recruitment grade in the receiving unit.<br/>
        2. I agree to revert to initial recruitment Grade Pay (if applicable under extant rules).<br/>
        3. I will NOT claim Transfer Grant, TA/DA, or Joining Time.<br/>
        4. No D&amp;AR / Vigilance / SPE case is pending against me. (Status: ${v(a.darStatus)})
      </div>
      <div class="sig-grid" style="margin-top:40px;">
        <div class="sig-cell">Controlling Officer Forwarded &amp; Seal</div>
        <div class="sig-cell"><strong>Applicant Signature</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})<br/>Mob: ${v(a.mobile, '')}</div>
      </div>
    `;
  }

  if (docId === 'para226_undertaking') {
    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'अपरिवर्तनीय बॉटम सीनियरिटी घोषणा पत्र' : 'IRREVOCABLE UNDERTAKING — BOTTOM SENIORITY & NO-WITHDRAWAL'}</h1>
        <div class="sub">Rule 230 IREC Vol-I • Para 310 IREM Vol-I • Railway Board RBE No. 131/2017 &amp; 08/2019</div>
      </div>
      <div class="to-block"><strong>To,</strong> The Sr. DPO / DRM (P), ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr}</div>
      <p>I, <strong>${v(a.name)}</strong>, S/o / W/o <strong>${v(a.fatherName)}</strong>, HRMS ID: <strong>${v(a.hrmsId)}</strong>, PF No.: <strong>${v(a.pfNumber)}</strong>, working as <strong>${v(a.post)}</strong> (${v(a.department)}, ${v(a.payLevel)}, GP ₹${v(a.gradePay)}) at <strong>${v(a.station)}, ${v(a.division)} Division, ${v(a.zone)}</strong>, do hereby solemnly affirm:</p>
      <ol style="line-height:1.85">
        <li>That I have voluntarily applied for mutual transfer with <strong>${v(b.name)}</strong> (HRMS ID: <strong>${v(b.hrmsId)}</strong>), ${v(b.post)}, ${v(b.division)} Division, ${v(b.zone)}.</li>
        <li>That I unconditionally accept <strong>bottom seniority</strong> (seniority of the junior-most of the two) in the receiving seniority unit per Rule 230 IREC Vol-I &amp; Para 310 IREM Vol-I.</li>
        <li>That per <strong>RBE No. 08/2019</strong>, I shall <strong>NOT backtrack or withdraw</strong> after mutual transfer orders are issued.</li>
        <li>That I shall NOT claim TA/DA, Transfer Grant, or Joining Time from Railway Administration.</li>
      </ol>
      <div class="sig-grid" style="margin-top:42px;">
        <div class="sig-cell">Witness / Supervisor Signature &amp; Seal</div>
        <div class="sig-cell"><strong>Employee Signature</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})</div>
      </div>
    `;
  }

  if (docId === 'reversion_consent') {
    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'पदावनति (REVERSION) सहमति घोषणा पत्र' : 'REVERSION CONSENT DECLARATION (PROMOTEE TO DIRECT RECRUIT GRADE)'}</h1>
        <div class="sub">Railway Board Circular RBE No. 134/2007, 107/2007 &amp; 21/2014</div>
      </div>
      <div class="to-block"><strong>To,</strong> The Sr. DPO, ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr}</div>
      <p>I, <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>), currently working as <strong>${v(a.post)}</strong> (${v(a.payLevel)}, GP ₹${v(a.gradePay)}, Basic ₹${v(a.basicPay)}) in ${v(a.department)} Department at ${v(a.station)}, seek mutual transfer with <strong>${v(b.name)}</strong> (HRMS ID: <strong>${v(b.hrmsId)}</strong>), ${v(b.division)} Division, ${v(b.zone)}.</p>
      <div class="box">
        I hereby unconditionally give my consent to <strong>revert to my initial Direct Recruitment grade/post</strong> in the receiving division/zone if required under RBE No. 134/2007 / 21/2014 due to mode-of-recruitment or educational qualification norms. My pay fixation may be governed strictly under extant FR 15(a) / RBE pay protection rules.
      </div>
      <div class="sig-grid" style="margin-top:44px;">
        <div class="sig-cell">Controlling Officer Forwarded &amp; Seal</div>
        <div class="sig-cell"><strong>Employee Signature</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})</div>
      </div>
    `;
  }

  if (docId === 'chain_3way') {
    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'त्रि-पक्षीय (3-WAY) पारस्परिक स्थानांतरण संयुक्त आवेदन' : '3-WAY CHAIN MUTUAL TRANSFER JOINT APPLICATION'}</h1>
        <div class="sub">Rule 230 IREC Vol-I &amp; IREM Vol-I Para 226 (Closed-Loop A → B → C → A)</div>
      </div>
      <p>We, the undersigned three Railway employees, voluntarily apply for a <strong>3-Way Closed-Loop Mutual Transfer</strong> on equal grade/cadre &amp; bottom seniority basis:</p>
      <table class="proforma-table">
        <thead>
          <tr><th>Particulars</th><th>Employee A</th><th>Employee B</th><th>Employee C</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>Name &amp; HRMS ID</strong></td><td>${v(a.name)}<br/>${v(a.hrmsId)}</td><td>${v(b.name)}<br/>${v(b.hrmsId)}</td><td>${v(c.name)}<br/>${v(c.hrmsId)}</td></tr>
          <tr><td><strong>Current Unit</strong></td><td>${v(a.division)} (${v(a.zone)})</td><td>${v(b.division)} (${v(b.zone)})</td><td>${v(c.division)} (${v(c.zone)})</td></tr>
          <tr><td><strong>Target Unit</strong></td><td>→ ${v(b.division)} (${v(b.zone)})</td><td>→ ${v(c.division)} (${v(c.zone)})</td><td>→ ${v(a.division)} (${v(a.zone)})</td></tr>
          <tr><td><strong>Post / Dept / GP</strong></td><td>${v(a.post)}<br/>GP ₹${v(a.gradePay)}</td><td>${v(b.post)}<br/>GP ₹${v(b.gradePay)}</td><td>${v(c.post)}<br/>GP ₹${v(c.gradePay)}</td></tr>
          <tr><td><strong>Category / Mobile</strong></td><td>${v(a.category)}<br/>${v(a.mobile)}</td><td>${v(b.category)}<br/>${v(b.mobile)}</td><td>${v(c.category)}<br/>${v(c.mobile)}</td></tr>
        </tbody>
      </table>
      <div class="box">All three applicants unconditionally accept bottom seniority (Para 310 IREM), no-backtracking (RBE 08/2019), and waive TA/DA/joining time claims.</div>
      <div class="sig-grid" style="margin-top:34px;">
        <div class="sig-cell"><strong>Employee A</strong><br/>${v(a.name, '')}</div>
        <div class="sig-cell"><strong>Employee B</strong><br/>${v(b.name, '')}</div>
        <div class="sig-cell"><strong>Employee C</strong><br/>${v(c.name, '')}</div>
      </div>
    `;
  }

  if (docId === 'noc_vigilance') {
    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'NOC / सतर्कता / SPE / D&AR क्लीयरेंस अनुरोध' : 'REQUEST FOR NOC, VIGILANCE, SPE & D&AR CLEARANCE CERTIFICATE'}</h1>
        <div class="sub">Railway Board Time-Bound Mutual Transfer Processing (RBE 203/2019)</div>
      </div>
      <div class="to-block"><strong>To,</strong> The Sr. DPO / Vigilance Branch, ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr}</div>
      <div class="subject">Subject: Expeditious Vigilance, SPE &amp; D&amp;AR Clearance for Mutual Transfer with ${v(b.division)} Division (${v(b.zone)}).</div>
      <p>Sir/Madam, kindly verify and issue Vigilance, SPE, and major/minor penalty D&amp;AR clearance for <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>, PF: <strong>${v(a.pfNumber)}</strong>, Bill Unit: <strong>${v(a.billUnit)}</strong>, ${v(a.post)}, ${v(a.payLevel)}) to expedite my pending mutual transfer with <strong>${v(b.name)}</strong> (HRMS ID: <strong>${v(b.hrmsId)}</strong>).</p>
      <div class="box">Declared Status: ${v(a.darStatus)} &nbsp;|&nbsp; APAR: ${v(a.aparSummary)}</div>
      <div class="sig-grid" style="margin-top:42px;">
        <div class="sig-cell">Forwarded by Immediate Supervisor</div>
        <div class="sig-cell"><strong>Applicant</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})</div>
      </div>
    `;
  }

  if (docId === 'quarter_undertaking') {
    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'रेलवे आवास समर्पण घोषणा पत्र' : 'UNDERTAKING FOR SURRENDER / VACATION OF RAILWAY QUARTER'}</h1>
        <div class="sub">Pre-Relief Clearance Requirement (RBE 131/2017)</div>
      </div>
      <div class="to-block"><strong>To,</strong> The Estate Officer / Sr. DPO, ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr}</div>
      <p>I, <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>, ${v(a.post)}, ${v(a.station)}), currently allotted Railway Quarter No. <strong>${v(a.quarterNo)}</strong>, hereby undertake to vacate and hand over peaceful possession of the said Railway Quarter before my final relief on mutual transfer (or strictly comply with permissible retention / damage rent rules).</p>
      <div class="sig-grid" style="margin-top:42px;">
        <div class="sig-cell">IOW / SSE (Works) No-Dues &amp; Seal</div>
        <div class="sig-cell"><strong>Employee Signature</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})</div>
      </div>
    `;
  }

  return `
    <div class="gov-header">
      <h1>${lang === 'hi' ? 'पति-पत्नी / दिव्यांगजन प्राथमिकता आवेदन' : 'SPOUSE GROUND / PwBD PRIORITY FORWARDING REPRESENTATION'}</h1>
      <div class="sub">Railway Board Priority Guidelines (RBE No. 23/2010 &amp; DoPT Instructions)</div>
    </div>
    <div class="to-block"><strong>To,</strong> The Sr. DPO, ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr}</div>
    <div class="subject">Subject: Request for Priority Forwarding of Mutual Transfer on Spouse / PwBD Ground.</div>
    <p>Sir/Madam, I, <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>, ${v(a.post)}, ${v(a.department)}, GP ₹${v(a.gradePay)}) at ${v(a.station)}, request priority processing of my mutual transfer with <strong>${v(b.name)}</strong> (HRMS ID: <strong>${v(b.hrmsId)}</strong>), ${v(b.division)} Division, ${v(b.zone)}:</p>
    <div class="box">
      &#9744; <strong>Spouse Ground:</strong> Spouse posted at / near ${v(b.division)} (Attach Working Certificate).<br/>
      &#9744; <strong>PwBD Protection:</strong> Person with Benchmark Disability seeking accessible posting (Attach Disability Certificate).
    </div>
    <div class="sig-grid" style="margin-top:42px;">
      <div class="sig-cell">Controlling Officer Forwarded &amp; Seal</div>
      <div class="sig-cell"><strong>Employee Signature</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})<br/>Mob: ${v(a.mobile, '')}</div>
    </div>
  `;
}

export default function FormsProformaStudio({
  prefillPartner,
  onClearPrefill,
}: {
  prefillPartner?: Partial<TransferCardData> | null;
  onClearPrefill?: () => void;
}) {
  const { user, transferRequest } = useUser();
  const [selectedDoc, setSelectedDoc] = useState<DocId>('joint_annexure_a');
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [copied, setCopied] = useState(false);

  const [empA, setEmpA] = useState<EmpFields>(EMPTY_EMP);
  const [empB, setEmpB] = useState<EmpFields>({
    ...EMPTY_EMP,
    zone: 'West Central Railway',
    division: 'Kota',
  });
  const [empC, setEmpC] = useState<EmpFields>({
    ...EMPTY_EMP,
    zone: 'Northern Railway',
    division: 'Delhi',
  });

  useEffect(() => {
    if (!user && !transferRequest) return;
    setEmpA((prev) => ({
      ...prev,
      name: prev.name || user?.name || '',
      hrmsId: prev.hrmsId || user?.hrmsId || '',
      mobile: prev.mobile || (user?.mobile && !user.mobile.includes('*') ? user.mobile : ''),
      post: prev.post || transferRequest?.post || '',
      department: prev.department || transferRequest?.department || '',
      gradePay: transferRequest?.gradePay || prev.gradePay,
      payLevel: gpToLevel(transferRequest?.gradePay || prev.gradePay),
      category: transferRequest?.category || prev.category,
      appointedAgainst: user?.appointedAgainstCategory || transferRequest?.category || prev.appointedAgainst,
      zone: prev.zone || transferRequest?.zone || '',
      division: prev.division || transferRequest?.division || '',
      station: prev.station || transferRequest?.station || '',
      medicalCat: user?.medicalCategory || prev.medicalCat,
      qualification: prev.qualification || (user?.educationalQualifications || []).join(', '),
      recruitmentMode: user?.recruitmentType || prev.recruitmentMode,
    }));
  }, [user, transferRequest]);

  useEffect(() => {
    if (!prefillPartner) return;
    setEmpB((prev) => ({
      ...prev,
      name: prefillPartner.name || prev.name,
      hrmsId: prefillPartner.hrmsId || prev.hrmsId,
      zone: prefillPartner.zone || prev.zone,
      division: prefillPartner.division || prev.division,
      station: prefillPartner.station && prefillPartner.station !== 'Unspecified' ? prefillPartner.station : prev.station,
      department: prefillPartner.department || prev.department,
      post: prefillPartner.post || prev.post,
      gradePay: prefillPartner.gradePay || prev.gradePay,
      payLevel: gpToLevel(prefillPartner.gradePay || prev.gradePay),
      category: prefillPartner.category || prev.category,
      mobile:
        prefillPartner.contactMobile && !prefillPartner.contactMobile.includes('*')
          ? prefillPartner.contactMobile
          : prev.mobile,
    }));
    setSelectedDoc('joint_annexure_a');
  }, [prefillPartner]);

  const activeDoc = DOC_LIST.find((d) => d.id === selectedDoc)!;
  const todayStr = new Date().toLocaleDateString('en-IN');

  const generatedHtml = useMemo(
    () => buildDocHtml(selectedDoc, lang, empA, empB, empC, todayStr),
    [selectedDoc, lang, empA, empB, empC, todayStr]
  );

  const handlePrintPdf = () => {
    openPrintableDocument(activeDoc.title, generatedHtml);
    toast.success('Opened print preview — choose "Save as PDF".');
  };

  const handlePrintCompleteFilePack = () => {
    const checklistHtml = `
      <div class="gov-header">
        <h1>MUTUAL TRANSFER COMPLETE DRM(P) SUBMISSION CHECKLIST</h1>
        <div class="sub">Prepared via IRMutual (irmutual.in) • ${todayStr}</div>
      </div>
      <ol style="line-height:2.0; font-size:13px;">
        <li>&#9744; <strong>Joint Annexure-A / Proforma-D</strong> (in duplicate/triplicate, with self-attested photos &amp; controlling officer seal)</li>
        <li>&#9744; <strong>Irrevocable Bottom Seniority &amp; No-Backtrack Undertaking</strong> (RBE 08/2019)</li>
        <li>&#9744; <strong>Notarized Stamp Paper Affidavit</strong> (₹10 / ₹100 Non-Judicial Stamp Paper)</li>
        <li>&#9744; <strong>Service Record, Vigilance, D&amp;AR &amp; Last 3 Years APAR Certificate</strong></li>
        <li>&#9744; <strong>Self-Attested Copies:</strong> Initial Appointment Letter, Caste Certificate (if SC/ST/OBC), Educational Qualification (ITI/Diploma/Degree), Railway ID &amp; Latest Pay Slip</li>
        <li>&#9744; <strong>Reversion Consent Letter</strong> (if Promotee exchanging with Direct Recruit under RBE 134/2007)</li>
        <li>&#9744; <strong>Railway Quarter Vacation / No-Dues Undertaking</strong> (if quarter allotted)</li>
        <li>&#9744; <strong>HRMS Portal Application Screenshot</strong> (<code>hrms.indianrail.gov.in</code>)</li>
      </ol>
      <div class="box"><strong>Reminder:</strong> Keep one complete xerox set with receiving stamp from your Personnel Branch / Ch. OS.</div>
    `;
    const packIds: DocId[] = [
      'joint_annexure_a',
      'para226_undertaking',
      'stamp_affidavit',
      'office_vigilance_cert',
      'quarter_undertaking',
    ];
    const combined =
      packIds
        .map((id) => buildDocHtml(id, lang, empA, empB, empC, todayStr))
        .join('<div style="page-break-after:always;"></div>') +
      `<div style="page-break-after:always;"></div>${checklistHtml}`;

    openPrintableDocument('Complete DRM Mutual Transfer File Pack (6-in-1)', combined);
    toast.success('Opened 6-in-1 Complete File Pack — select "Save as PDF"!');
  };

  const handleDownloadWord = () => {
    const docContent = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(activeDoc.title)}</title><style>body{font-family:Arial,sans-serif;font-size:11pt;line-height:1.45}table{border-collapse:collapse;width:100%}th,td{border:1px solid #333;padding:5px}</style></head><body>${generatedHtml}</body></html>`;
    const blob = new Blob([docContent], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedDoc}_${empA.hrmsId || 'irmutual'}.doc`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Word (.doc) file downloaded!');
  };

  const handleCopyPlain = () => {
    const tmp = document.createElement('div');
    tmp.innerHTML = generatedHtml;
    navigator.clipboard.writeText(tmp.innerText || tmp.textContent || '');
    setCopied(true);
    toast.success('Copied document text.');
    setTimeout(() => setCopied(false), 2000);
  };

  const updateEmp = (
    setter: React.Dispatch<React.SetStateAction<EmpFields>>,
    field: keyof EmpFields,
    value: string
  ) => {
    setter((prev) => ({
      ...prev,
      [field]: value,
      ...(field === 'gradePay' ? { payLevel: gpToLevel(value) } : {}),
    }));
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="glass-layer-1 rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#0A2E2E] dark:bg-teal-500 text-[#FBF8F3] dark:text-[#061D1D] flex items-center justify-center shrink-0">
            <FileCheck2 size={24} />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A2E2E] dark:text-[#F4F1EA]">
              Official DRM Proforma &amp; Forms Studio
            </h1>
            <p className="text-xs sm:text-sm text-[#5C625F] dark:text-[#98A29E] mt-0.5">
              12 authentic Indian Railways forms (Annexure-A / Proforma-D, Stamp Affidavit, Vigilance/APAR Cert, Relieving &amp; Joining) — single PDF or 6-in-1 File Pack
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          <button
            type="button"
            onClick={handlePrintCompleteFilePack}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C85A26] hover:opacity-90 text-white text-xs font-extrabold cursor-pointer shadow-sm"
          >
            <FolderArchive size={15} /> Print 6-in-1 DRM File Pack (PDF)
          </button>
          <div className="flex gap-1 glass-chip p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer',
                lang === 'en' ? 'bg-[#0A2E2E] text-white' : 'text-[#5C625F]'
              )}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang('hi')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer',
                lang === 'hi' ? 'bg-[#0A2E2E] text-white' : 'text-[#5C625F]'
              )}
            >
              हिंदी
            </button>
          </div>
        </div>
      </div>

      {/* Auto-fill banner */}
      {prefillPartner && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200">
          <span>
            <strong>Partner auto-filled into Employee B:</strong> {prefillPartner.name} ({prefillPartner.division || prefillPartner.zone}, {prefillPartner.post} • GP ₹{prefillPartner.gradePay}). Complete remaining blanks and export PDF!
          </span>
          {onClearPrefill && (
            <button type="button" onClick={onClearPrefill} className="p-1 hover:opacity-70 cursor-pointer">
              <X size={15} />
            </button>
          )}
        </div>
      )}

      {/* 12 Document Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {DOC_LIST.map((doc) => {
          const Icon = doc.icon;
          const active = selectedDoc === doc.id;
          return (
            <button
              key={doc.id}
              type="button"
              onClick={() => setSelectedDoc(doc.id)}
              className={cn(
                'text-left p-3.5 rounded-2xl border transition-colors cursor-pointer space-y-1.5',
                active
                  ? 'obsidian-vault text-[#F4F1EA] border-transparent shadow-md'
                  : 'glass-porcelain text-[#141C1B] dark:text-[#F4F1EA] hover:border-[#0D6B5E]/40'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon size={16} className={active ? 'text-amber-300' : 'text-[#0D6B5E] dark:text-teal-400'} />
                <span
                  className={cn(
                    'font-mono text-[9px] font-bold px-2 py-0.5 rounded-full',
                    active
                      ? 'bg-white/15 text-teal-200'
                      : 'bg-[#E4F2ED] text-[#0A2E2E] dark:bg-teal-950 dark:text-teal-300'
                  )}
                >
                  {doc.ref}
                </span>
              </div>
              <div className="font-bold text-xs leading-snug">
                {lang === 'hi' ? doc.titleHi : doc.title}
              </div>
            </button>
          );
        })}
      </div>

      {/* Form Inputs + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-porcelain rounded-2xl p-4 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0A2E2E] dark:text-teal-300">
              Employee A (Your Details)
            </h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {(
                [
                  ['name', 'Full Name'],
                  ['fatherName', "Father's / Husband's Name"],
                  ['hrmsId', 'HRMS ID'],
                  ['pfNumber', 'PF / Employee No.'],
                  ['billUnit', 'Bill Unit No.'],
                  ['depotOffice', 'Depot / Office'],
                  ['post', 'Post / Designation'],
                  ['department', 'Department'],
                  ['gradePay', 'Grade Pay (e.g. 1900)'],
                  ['basicPay', 'Basic Pay (7th CPC)'],
                  ['zone', 'Current Zone'],
                  ['division', 'Current Division'],
                  ['station', 'Station'],
                  ['mobile', 'Mobile No.'],
                  ['category', 'Category (UR/OBC/SC/ST)'],
                  ['appointedAgainst', 'Appointed Against'],
                  ['doa', 'DOA (Date of Appt)'],
                  ['dop', 'DOP (Date of Promo)'],
                  ['dob', 'DOB'],
                  ['medicalCat', 'Medical Class'],
                  ['quarterNo', 'Railway Quarter No.'],
                  ['relievingOrderNo', 'NOC / Order No.'],
                ] as Array<[keyof EmpFields, string]>
              ).map(([key, label]) => (
                <label key={key} className="block">
                  <span className="text-[10px] font-bold text-[#5C625F]">{label}</span>
                  <input
                    value={empA[key]}
                    onChange={(e) => updateEmp(setEmpA, key, e.target.value)}
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#0A2E2E]/15 dark:border-slate-700 outline-none focus:ring-1 focus:ring-[#0D6B5E]"
                  />
                </label>
              ))}
            </div>
            <label className="block text-xs">
              <span className="text-[10px] font-bold text-[#5C625F]">D&amp;AR / Vigilance Status</span>
              <input
                value={empA.darStatus}
                onChange={(e) => updateEmp(setEmpA, 'darStatus', e.target.value)}
                className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#0A2E2E]/15 outline-none"
              />
            </label>
            <label className="block text-xs">
              <span className="text-[10px] font-bold text-[#5C625F]">Last 3 Years APAR Grading</span>
              <input
                value={empA.aparSummary}
                onChange={(e) => updateEmp(setEmpA, 'aparSummary', e.target.value)}
                className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#0A2E2E]/15 outline-none"
              />
            </label>
          </div>

          <div className="glass-porcelain rounded-2xl p-4 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#C85A26]">
              Employee B ({selectedDoc === 'oneway_irrt' ? 'Target Unit' : 'Mutual Partner'})
            </h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {(
                [
                  ['name', 'Partner Name'],
                  ['hrmsId', 'Partner HRMS ID'],
                  ['pfNumber', 'PF / Employee No.'],
                  ['billUnit', 'Bill Unit No.'],
                  ['post', 'Post / Designation'],
                  ['department', 'Department'],
                  ['gradePay', 'Grade Pay'],
                  ['basicPay', 'Basic Pay'],
                  ['zone', 'Zone'],
                  ['division', 'Division'],
                  ['station', 'Station'],
                  ['mobile', 'Mobile No.'],
                  ['category', 'Category'],
                  ['appointedAgainst', 'Appointed Against'],
                ] as Array<[keyof EmpFields, string]>
              ).map(([key, label]) => (
                <label key={key} className="block">
                  <span className="text-[10px] font-bold text-[#5C625F]">{label}</span>
                  <input
                    value={empB[key]}
                    onChange={(e) => updateEmp(setEmpB, key, e.target.value)}
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#0A2E2E]/15 dark:border-slate-700 outline-none focus:ring-1 focus:ring-[#0D6B5E]"
                  />
                </label>
              ))}
            </div>
          </div>

          {selectedDoc === 'chain_3way' && (
            <div className="glass-porcelain rounded-2xl p-4 space-y-3">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0D6B5E]">
                Employee C (3rd Chain Member)
              </h2>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {(
                  [
                    ['name', 'Name'],
                    ['hrmsId', 'HRMS ID'],
                    ['zone', 'Zone'],
                    ['division', 'Division'],
                    ['post', 'Post'],
                    ['gradePay', 'Grade Pay'],
                    ['category', 'Category'],
                    ['mobile', 'Mobile'],
                  ] as Array<[keyof EmpFields, string]>
                ).map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="text-[10px] font-bold text-[#5C625F]">{label}</span>
                    <input
                      value={empC[key]}
                      onChange={(e) => updateEmp(setEmpC, key, e.target.value)}
                      className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#0A2E2E]/15 outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Live A4 Preview */}
        <div className="lg:col-span-7 space-y-3">
          <div className="glass-porcelain rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold text-sm text-[#0A2E2E] dark:text-white">
                {lang === 'hi' ? activeDoc.titleHi : activeDoc.title}
              </div>
              <div className="text-[11px] text-[#5C625F]">{activeDoc.desc}</div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0A2E2E] text-white text-xs font-bold cursor-pointer hover:bg-[#0D6B5E]"
              >
                <Printer size={14} /> Save PDF / Print
              </button>
              <button
                type="button"
                onClick={handleDownloadWord}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-chip text-xs font-bold text-[#0A2E2E] dark:text-white cursor-pointer"
              >
                <Download size={14} /> Word (.doc)
              </button>
              <button
                type="button"
                onClick={handleCopyPlain}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-chip text-xs font-bold text-[#0A2E2E] dark:text-white cursor-pointer"
              >
                {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div
            className="bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-[12px] leading-relaxed overflow-x-auto proforma-preview"
            dangerouslySetInnerHTML={{ __html: generatedHtml }}
          />
          <style>{`
            .proforma-preview .gov-header { text-align:center; border-bottom:2px solid #0A2E2E; padding-bottom:8px; margin-bottom:12px; }
            .proforma-preview h1 { font-size:14px; font-weight:800; margin:0; color:#0A2E2E; }
            .proforma-preview .sub { font-size:10px; color:#475569; margin-top:2px; }
            .proforma-preview .to-block { margin:10px 0; font-size:11.5px; }
            .proforma-preview .subject { font-weight:700; margin:10px 0; border-left:3px solid #0A2E2E; padding-left:8px; }
            .proforma-preview .photo-row { display:flex; gap:10px; align-items:stretch; margin:10px 0; }
            .proforma-preview .photo-box { width:110px; min-height:80px; border:1px dashed #64748b; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; font-size:9px; color:#475569; padding:4px; }
            .proforma-preview .proforma-table { width:100%; border-collapse:collapse; margin:10px 0; font-size:11px; }
            .proforma-preview .proforma-table th, .proforma-preview .proforma-table td { border:1px solid #334155; padding:5px 7px; vertical-align:top; text-align:left; }
            .proforma-preview .proforma-table th { background:#f1f5f9; font-weight:700; }
            .proforma-preview .box { background:#f8fafc; border:1px solid #cbd5e1; padding:8px 10px; border-radius:6px; margin:10px 0; font-size:11px; }
            .proforma-preview .sig-grid { display:flex; justify-content:space-between; gap:12px; margin-top:26px; font-size:10.5px; }
            .proforma-preview .sig-cell { flex:1; text-align:center; border-top:1px solid #334155; padding-top:4px; }
          `}</style>
        </div>
      </div>
    </div>
  );
}
