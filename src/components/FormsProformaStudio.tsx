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
} from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../context/UserContext';
import { escapeHtml, openPrintableDocument } from '../lib/api';
import { cn } from '../lib/cn';

type DocId =
  | 'joint_annexure_a'
  | 'para226_undertaking'
  | 'reversion_consent'
  | 'chain_3way'
  | 'noc_vigilance'
  | 'quarter_undertaking'
  | 'spouse_pwbd';

interface EmpFields {
  name: string;
  fatherName: string;
  hrmsId: string;
  pfNumber: string;
  post: string;
  department: string;
  gradePay: string;
  payLevel: string;
  category: string;
  zone: string;
  division: string;
  station: string;
  doa: string;
  dob: string;
  medicalCat: string;
  mobile: string;
  qualification: string;
  recruitmentMode: string;
  quarterNo: string;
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
    title: 'Joint Annexure-A Proforma',
    titleHi: 'संयुक्त अनुलग्नक-A (Annexure-A) प्रपत्र',
    ref: 'IREM Vol-I Para 226',
    desc: 'Standard DRM-to-DRM Inter-Railway / Inter-Division mutual transfer proforma with comparison table, photo boxes & Sr. DPO endorsement.',
    icon: FileText,
  },
  {
    id: 'para226_undertaking',
    title: 'Bottom Seniority & No-Backtrack Undertaking',
    titleHi: 'बॉटम सीनियरिटी व अपरिवर्तनीय घोषणा पत्र',
    ref: 'RBE 08/2019',
    desc: 'Mandatory irrevocable undertaking accepting bottom seniority and agreeing not to withdraw after transfer order issue.',
    icon: Scale,
  },
  {
    id: 'reversion_consent',
    title: 'Reversion Consent Letter (Promotee)',
    titleHi: 'पदावनति (Reversion) सहमति पत्र',
    ref: 'RBE 107/2007',
    desc: 'Declaration for promoted employees consenting to revert to initial direct-recruitment post & pay level.',
    icon: AlertTriangle,
  },
  {
    id: 'chain_3way',
    title: '3-Way Chain Joint Application',
    titleHi: 'त्रि-पक्षीय (3-Way) म्यूचुअल ट्रांसफर आवेदन',
    ref: 'Para 226 Chain',
    desc: 'Triangular A → B → C → A mutual transfer table with declarations and 3 signature blocks.',
    icon: GitBranch,
  },
  {
    id: 'noc_vigilance',
    title: 'NOC / Vigilance / SPE / D&AR Request',
    titleHi: 'NOC / सतर्कता / D&AR क्लीयरेंस अनुरोध',
    ref: 'RBE 203/2019',
    desc: 'Forwarding request for Vigilance, SPE, and major-penalty D&AR clearance certificate from Personnel Branch.',
    icon: ShieldCheck,
  },
  {
    id: 'quarter_undertaking',
    title: 'Railway Quarter Surrender / Vacation',
    titleHi: 'रेलवे आवास समर्पण घोषणा पत्र',
    ref: 'RBE 131/2017',
    desc: 'Undertaking to vacate official Railway quarter before relief or settle penal rent/retention norms.',
    icon: Home,
  },
  {
    id: 'spouse_pwbd',
    title: 'Spouse Ground / PwBD Priority Letter',
    titleHi: 'पति-पत्नी / दिव्यांगजन प्राथमिकता आवेदन',
    ref: 'RBE 23/2010',
    desc: 'Representation requesting priority forwarding on spouse posting ground or PwBD employee protection.',
    icon: HeartHandshake,
  },
];

const EMPTY_EMP: EmpFields = {
  name: '',
  fatherName: '',
  hrmsId: '',
  pfNumber: '',
  post: '',
  department: '',
  gradePay: '1900',
  payLevel: 'Level 2',
  category: 'UR',
  zone: '',
  division: '',
  station: '',
  doa: '',
  dob: '',
  medicalCat: 'A1 / B1',
  mobile: '',
  qualification: '',
  recruitmentMode: 'Direct Recruitment (RRB/RRC)',
  quarterNo: 'Not Allotted',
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

export default function FormsProformaStudio() {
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

  // Auto-populate Employee 1 from logged-in profile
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
      zone: prev.zone || transferRequest?.zone || '',
      division: prev.division || transferRequest?.division || '',
      station: prev.station || transferRequest?.station || '',
      medicalCat: user?.medicalCategory || prev.medicalCat,
      qualification: prev.qualification || (user?.educationalQualifications || []).join(', '),
      recruitmentMode: user?.recruitmentType || prev.recruitmentMode,
    }));
  }, [user, transferRequest]);

  const activeDoc = DOC_LIST.find((d) => d.id === selectedDoc)!;
  const todayStr = new Date().toLocaleDateString('en-IN');

  const v = (val: string, fallback = '________________') => escapeHtml(val.trim() || fallback);

  const generatedHtml = useMemo(() => {
    const a = empA;
    const b = empB;
    const c = empC;

    if (selectedDoc === 'joint_annexure_a') {
      const heading =
        lang === 'hi'
          ? 'भारतीय रेल — अनुलग्नक-A (पारस्परिक स्थानांतरण संयुक्त आवेदन प्रपत्र)'
          : 'INDIAN RAILWAYS — ANNEXURE-A (JOINT MUTUAL TRANSFER APPLICATION PROFORMA)';
      return `
        <div class="gov-header">
          <h1>${heading}</h1>
          <div class="sub">Under IREM Vol-I Para 226 &amp; Railway Board RBE No. 131/2017, 22/2018 &amp; 08/2019</div>
        </div>
        <div class="to-block">
          <strong>${lang === 'hi' ? 'सेवा में,' : 'To,'}</strong><br/>
          ${lang === 'hi' ? 'वरिष्ठ मंडल कार्मिक अधिकारी (Sr. DPO),' : 'The Senior Divisional Personnel Officer (Sr. DPO),'}<br/>
          ${v(a.division)} Division, ${v(a.zone)}<br/>
          <em>(${lang === 'hi' ? 'उचित माध्यम से — नियंत्रक अधिकारी द्वारा अग्रेषित' : 'Through Proper Channel — Controlling Officer / Branch Officer'})</em>
        </div>
        <div class="photo-row">
          <div class="photo-box">Paste Passport Photo<br/><strong>Employee A</strong><br/>(Self-Attested)</div>
          <div style="flex:1; font-size:11.5px; padding-top:8px;">
            <strong>Date:</strong> ${todayStr}<br/>
            <strong>Type:</strong> ${a.zone && b.zone && a.zone !== b.zone ? 'Inter-Railway Mutual Transfer' : 'Inter-Division Mutual Transfer'}<br/>
            <strong>Rule:</strong> IREM Vol-I Para 226 (Bottom Seniority)
          </div>
          <div class="photo-box">Paste Passport Photo<br/><strong>Employee B</strong><br/>(Self-Attested)</div>
        </div>
        <table class="proforma-table">
          <thead>
            <tr>
              <th style="width:30%">Particulars / विवरण</th>
              <th style="width:35%">Employee A (Applicant 1)</th>
              <th style="width:35%">Employee B (Partner 2)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td><strong>1. Full Name / पूरा नाम</strong></td><td>${v(a.name)}</td><td>${v(b.name)}</td></tr>
            <tr><td><strong>2. Father&apos;s / Husband&apos;s Name</strong></td><td>${v(a.fatherName)}</td><td>${v(b.fatherName)}</td></tr>
            <tr><td><strong>3. HRMS ID / PF No.</strong></td><td>${v(a.hrmsId)} / ${v(a.pfNumber)}</td><td>${v(b.hrmsId)} / ${v(b.pfNumber)}</td></tr>
            <tr><td><strong>4. Designation / Post &amp; Dept.</strong></td><td>${v(a.post)} (${v(a.department)})</td><td>${v(b.post)} (${v(b.department)})</td></tr>
            <tr><td><strong>5. Pay Level &amp; Grade Pay</strong></td><td>${v(a.payLevel)} (GP ₹${v(a.gradePay)})</td><td>${v(b.payLevel)} (GP ₹${v(b.gradePay)})</td></tr>
            <tr><td><strong>6. Present Zone / Div / Station</strong></td><td>${v(a.zone)}<br/>${v(a.division)} Div (${v(a.station)})</td><td>${v(b.zone)}<br/>${v(b.division)} Div (${v(b.station)})</td></tr>
            <tr><td><strong>7. Category / Roster</strong></td><td>${v(a.category)}</td><td>${v(b.category)}</td></tr>
            <tr><td><strong>8. Mode of Recruitment</strong></td><td>${v(a.recruitmentMode)}</td><td>${v(b.recruitmentMode)}</td></tr>
            <tr><td><strong>9. Date of Birth / Appointment</strong></td><td>DOB: ${v(a.dob)} | DOA: ${v(a.doa)}</td><td>DOB: ${v(b.dob)} | DOA: ${v(b.doa)}</td></tr>
            <tr><td><strong>10. Medical Category</strong></td><td>${v(a.medicalCat)}</td><td>${v(b.medicalCat)}</td></tr>
            <tr><td><strong>11. Educational Qualification</strong></td><td>${v(a.qualification)}</td><td>${v(b.qualification)}</td></tr>
            <tr><td><strong>12. Railway Quarter No.</strong></td><td>${v(a.quarterNo)}</td><td>${v(b.quarterNo)}</td></tr>
            <tr><td><strong>13. Contact Mobile No.</strong></td><td>${v(a.mobile)}</td><td>${v(b.mobile)}</td></tr>
          </tbody>
        </table>
        <div class="box">
          <strong>${lang === 'hi' ? 'संयुक्त घोषणा (Joint Declaration):' : 'JOINT DECLARATION:'}</strong>
          ${
            lang === 'hi'
              ? 'हम दोनों कर्मचारी घोषणा करते हैं कि ऊपर दी गई सभी जानकारी सत्य है। हम IREM Vol-I पैरा 226 के अंतर्गत बॉटम सीनियरिटी स्वीकार करते हैं एवं RBE 08/2019 के अनुसार आदेश जारी होने के पश्चात आवेदन वापस नहीं लेंगे। कोई भी DAR / सतर्कता / SPE मामला लंबित नहीं है।'
              : 'We both solemnly declare that all particulars furnished above are true and correct. We accept bottom seniority in the new unit as per IREM Vol-I Para 226, and undertake NOT to withdraw/backtrack once the mutual transfer order is issued (RBE 08/2019). No D&AR, Vigilance, or SPE case is pending against us.'
          }
        </div>
        <div class="sig-grid">
          <div class="sig-cell"><strong>Signature of Employee A</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})</div>
          <div class="sig-cell"><strong>Signature of Employee B</strong><br/>${v(b.name, '')} (${v(b.hrmsId, '')})</div>
        </div>
        <div class="endorsement-box">
          <strong>OFFICE ENDORSEMENT (To be filled by Controlling Officer / Branch Officer / Sr. DPO):</strong><br/><br/>
          1. Service particulars verified from Service Record &amp; HRMS: <strong>YES / NO</strong><br/>
          2. Probation period completed: <strong>YES / NO</strong> &nbsp;|&nbsp; Any D&amp;AR / Vigilance / SPE case pending: <strong>NO / YES</strong><br/>
          3. Recommended &amp; forwarded for issuing NOC / Mutual Transfer Order: <strong>YES / NO</strong><br/>
          <div class="sig-grid" style="margin-top:20px;">
            <div class="sig-cell">Supervisor / Controlling Officer (Seal)</div>
            <div class="sig-cell">Branch Officer / Sr. DPO (Seal)</div>
          </div>
        </div>
      `;
    }

    if (selectedDoc === 'para226_undertaking') {
      return `
        <div class="gov-header">
          <h1>${lang === 'hi' ? 'अपरिवर्तनीय घोषणा एवं बॉटम सीनियरिटी शपथ-पत्र' : 'IRREVOCABLE UNDERTAKING &amp; BOTTOM SENIORITY DECLARATION'}</h1>
          <div class="sub">Under IREM Vol-I Para 226 &amp; Railway Board RBE No. 08/2019</div>
        </div>
        <div class="to-block"><strong>Date:</strong> ${todayStr}<br/><strong>Place:</strong> ${v(a.station)} / ${v(a.division)} Division</div>
        <p>${
          lang === 'hi'
            ? `मैं <strong>${v(a.name)}</strong> (पुत्र/पुत्री ${v(a.fatherName)}), HRMS ID: <strong>${v(a.hrmsId)}</strong>, पदनाम: <strong>${v(a.post)}</strong> (${v(a.department)}, ${v(a.payLevel)} / GP ₹${v(a.gradePay)}), वर्तमान पदस्थापन: <strong>${v(a.station)}, ${v(a.division)} मंडल, ${v(a.zone)}</strong>, एतद्द्वारा सत्यनिष्ठा से घोषित करता/करती हूँ कि:`
            : `I, <strong>${v(a.name)}</strong> (S/o / D/o ${v(a.fatherName)}), HRMS ID: <strong>${v(a.hrmsId)}</strong>, Designation: <strong>${v(a.post)}</strong> (${v(a.department)}, ${v(a.payLevel)} / GP ₹${v(a.gradePay)}), presently working at <strong>${v(a.station)}, ${v(a.division)} Division, ${v(a.zone)}</strong>, do hereby solemnly declare and undertake as under:`
        }</p>
        <div class="box">
          <ol style="margin:0; padding-left:18px; line-height:1.8;">
            <li>I have mutually agreed to seek transfer on mutual exchange basis with <strong>${v(b.name)}</strong> (HRMS: <strong>${v(b.hrmsId)}</strong>), working at <strong>${v(b.division)} Division, ${v(b.zone)}</strong>.</li>
            <li>I accept the seniority of the junior-most among the two employees or the bottom seniority in the recruitment grade in the new unit as strictly laid down in <strong>IREM Vol-I Para 226</strong>.</li>
            <li>I understand that no Transfer Grant, Joining Time, or TA/DA is admissible for mutual transfer.</li>
            <li><strong>No Backtracking Clause (RBE 08/2019):</strong> I irrevocably undertake that I shall <strong>NOT request cancellation or withdrawal</strong> of my mutual transfer application once the transfer order is issued by the competent authority.</li>
            <li>I certify that my service record is clear of any pending D&amp;AR / Vigilance / SPE proceedings.</li>
          </ol>
        </div>
        <div class="sig-grid">
          <div class="sig-cell">Signature of Witness (Name &amp; HRMS)</div>
          <div class="sig-cell"><strong>Signature of Employee</strong><br/>${v(a.name, '')} • ${v(a.hrmsId, '')}<br/>Mob: ${v(a.mobile, '')}</div>
        </div>
      `;
    }

    if (selectedDoc === 'reversion_consent') {
      return `
        <div class="gov-header">
          <h1>${lang === 'hi' ? 'पदावनति (REVERSION) सहमति घोषणा पत्र' : 'REVERSION CONSENT DECLARATION FOR PROMOTEE STAFF'}</h1>
          <div class="sub">Under Railway Board RBE No. 107/2007 &amp; IREM Vol-I Para 226</div>
        </div>
        <div class="to-block"><strong>To,</strong> The Sr. DPO, ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr}</div>
        <div class="subject">Subject: Willingness / Consent for Reversion to Initial Direct Recruitment Grade for Mutual Transfer.</div>
        <p>I, <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>), currently working in promotional grade <strong>${v(a.post)}</strong> (${v(a.payLevel)}, GP ₹${v(a.gradePay)}) in ${v(a.department)} Department, have applied for mutual transfer with <strong>${v(b.name)}</strong> (HRMS: <strong>${v(b.hrmsId)}</strong>) of ${v(b.division)} Division, ${v(b.zone)}.</p>
        <div class="box">
          I hereby voluntarily give my unconditional consent to accept <strong>reversion to my initial direct recruitment post / lower Pay Level</strong> (as required under RBE 107/2007 and RBE 131/2017) with consequential fixation of pay and bottom seniority upon joining the new Railway/Division. I shall not claim any pay protection or seniority of the promotional post held prior to mutual transfer.
        </div>
        <div class="sig-grid">
          <div class="sig-cell">Controlling Officer Verification</div>
          <div class="sig-cell"><strong>Signature of Employee</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})</div>
        </div>
      `;
    }

    if (selectedDoc === 'chain_3way') {
      return `
        <div class="gov-header">
          <h1>${lang === 'hi' ? 'त्रि-पक्षीय (3-WAY) पारस्परिक स्थानांतरण संयुक्त आवेदन' : '3-WAY CHAIN MUTUAL TRANSFER JOINT APPLICATION'}</h1>
          <div class="sub">Closed Loop Swap: Employee A → B → C → A (IREM Vol-I Para 226)</div>
        </div>
        <div class="to-block"><strong>To,</strong> The Competent Authorities (Sr. DPO / GM(P)) of ${v(a.zone)}, ${v(b.zone)} &amp; ${v(c.zone)} &nbsp;|&nbsp; <strong>Date:</strong> ${todayStr}</div>
        <table class="proforma-table">
          <thead>
            <tr>
              <th>Particulars</th>
              <th>Employee A (→ B&apos;s Post)</th>
              <th>Employee B (→ C&apos;s Post)</th>
              <th>Employee C (→ A&apos;s Post)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td><strong>Name</strong></td><td>${v(a.name)}</td><td>${v(b.name)}</td><td>${v(c.name)}</td></tr>
            <tr><td><strong>HRMS ID</strong></td><td>${v(a.hrmsId)}</td><td>${v(b.hrmsId)}</td><td>${v(c.hrmsId)}</td></tr>
            <tr><td><strong>Post / Dept / GP</strong></td><td>${v(a.post)}<br/>${v(a.department)} • ₹${v(a.gradePay)}</td><td>${v(b.post)}<br/>${v(b.department)} • ₹${v(b.gradePay)}</td><td>${v(c.post)}<br/>${v(c.department)} • ₹${v(c.gradePay)}</td></tr>
            <tr><td><strong>Category</strong></td><td>${v(a.category)}</td><td>${v(b.category)}</td><td>${v(c.category)}</td></tr>
            <tr><td><strong>Present Posting</strong></td><td>${v(a.zone)}<br/>${v(a.division)} Div</td><td>${v(b.zone)}<br/>${v(b.division)} Div</td><td>${v(c.zone)}<br/>${v(c.division)} Div</td></tr>
            <tr><td><strong>Desired Posting</strong></td><td>${v(b.division)} Div (${v(b.zone)})</td><td>${v(c.division)} Div (${v(c.zone)})</td><td>${v(a.division)} Div (${v(a.zone)})</td></tr>
            <tr><td><strong>Mobile No.</strong></td><td>${v(a.mobile)}</td><td>${v(b.mobile)}</td><td>${v(c.mobile)}</td></tr>
          </tbody>
        </table>
        <div class="box">
          <strong>Triangular Undertaking:</strong> All three signatories jointly declare that the above chain forms a complete vacancy-neutral mutual exchange loop. We accept bottom seniority under IREM Vol-I Para 226 and irrevocably waive withdrawal once orders are issued (RBE 08/2019).
        </div>
        <div class="sig-grid-3">
          <div class="sig-cell"><strong>Employee A</strong><br/>${v(a.hrmsId, '')}</div>
          <div class="sig-cell"><strong>Employee B</strong><br/>${v(b.hrmsId, '')}</div>
          <div class="sig-cell"><strong>Employee C</strong><br/>${v(c.hrmsId, '')}</div>
        </div>
      `;
    }

    if (selectedDoc === 'noc_vigilance') {
      return `
        <div class="gov-header">
          <h1>${lang === 'hi' ? 'NOC, सतर्कता एवं D&AR क्लीयरेंस अनुरोध पत्र' : 'REQUEST FOR NOC, VIGILANCE, SPE &amp; D&amp;AR CLEARANCE CERTIFICATE'}</h1>
          <div class="sub">Under Railway Board RBE No. 203/2019</div>
        </div>
        <div class="to-block"><strong>To,</strong> The Sr. DPO / Branch Officer, ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr}</div>
        <div class="subject">Subject: Forwarding of NOC and Vigilance / SPE / D&amp;AR Clearance for Mutual Transfer.</div>
        <p>Sir/Madam,</p>
        <p>It is respectfully submitted that I, <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>), working as <strong>${v(a.post)}</strong> (${v(a.department)}, GP ₹${v(a.gradePay)}) at ${v(a.station)}, ${v(a.division)} Division, have submitted a joint mutual transfer application with <strong>${v(b.name)}</strong> (HRMS ID: <strong>${v(b.hrmsId)}</strong>) of ${v(b.division)} Division, ${v(b.zone)}.</p>
        <p>I kindly request you to verify my service records and forward the requisite <strong>No Objection Certificate (NOC)</strong> along with <strong>Vigilance, SPE, and D&amp;AR Clearance Certificate</strong> to ${v(b.division)} Division, ${v(b.zone)} at the earliest.</p>
        <div class="endorsement-box">
          <strong>OFFICE CLEARANCE PROFORMA:</strong><br/><br/>
          &#9744; No Vigilance Case Pending &nbsp;&nbsp; &#9744; No SPE / CBI Case Pending &nbsp;&nbsp; &#9744; No Major/Minor Penalty D&amp;AR Pending<br/>
          &#9744; Probation Completed &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; &#9744; Service Book &amp; APAR Verified
          <div class="sig-grid" style="margin-top:18px;">
            <div class="sig-cell">Applicant: ${v(a.name, '')} (${v(a.hrmsId, '')})</div>
            <div class="sig-cell">Sr. DPO / Competent Authority (Seal)</div>
          </div>
        </div>
      `;
    }

    if (selectedDoc === 'quarter_undertaking') {
      return `
        <div class="gov-header">
          <h1>${lang === 'hi' ? 'रेलवे आवास समर्पण एवं रिक्तिकरण घोषणा पत्र' : 'RAILWAY QUARTER SURRENDER / VACATION UNDERTAKING'}</h1>
          <div class="sub">Required Prior to Mutual Transfer Relief (RBE No. 131/2017)</div>
        </div>
        <div class="to-block"><strong>To,</strong> The Sr. DPO / Housing Authority, ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr}</div>
        <p>I, <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>), ${v(a.post)}, ${v(a.department)}, ${v(a.station)}, hereby declare regarding Railway Quarter No. <strong>${v(a.quarterNo)}</strong> that:</p>
        <div class="box">
          &#9744; I have <strong>NOT</strong> been allotted any Railway Quarter.<br/><br/>
          &#9744; I hold Railway Quarter No. <strong>${v(a.quarterNo)}</strong> and undertake to vacate and hand over peaceful possession with <em>No-Dues Certificate (NDC)</em> for electricity, water, and rent before being relieved on mutual transfer.
        </div>
        <div class="sig-grid">
          <div class="sig-cell">Quarter Inspector / SSE (Works)</div>
          <div class="sig-cell"><strong>Employee Signature</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})</div>
        </div>
      `;
    }

    return `
      <div class="gov-header">
        <h1>${lang === 'hi' ? 'पति-पत्नी / दिव्यांगजन आधार पर प्राथमिकता अनुरोध' : 'PRIORITY REPRESENTATION — SPOUSE GROUND / PwBD'}</h1>
        <div class="sub">Under Railway Board RBE No. 23/2010 &amp; DoPT Guidelines</div>
      </div>
      <div class="to-block"><strong>To,</strong> The Sr. DPO, ${v(a.division)} Division, ${v(a.zone)}<br/><strong>Date:</strong> ${todayStr}</div>
      <div class="subject">Subject: Request for Expedited Forwarding of Mutual Transfer Application on Spouse / PwBD Priority Ground.</div>
      <p>Sir/Madam,</p>
      <p>I, <strong>${v(a.name)}</strong> (HRMS ID: <strong>${v(a.hrmsId)}</strong>), working as <strong>${v(a.post)}</strong> (${v(a.department)}, GP ₹${v(a.gradePay)}) at ${v(a.station)}, have submitted my mutual transfer request with <strong>${v(b.name)}</strong> (HRMS ID: <strong>${v(b.hrmsId)}</strong>) of ${v(b.division)} Division, ${v(b.zone)}.</p>
      <div class="box">
        <strong>Ground Claimed (Attach supporting certificate):</strong><br/>
        &#9744; <strong>Spouse Ground:</strong> Spouse is posted at / near ${v(b.division)} (Attach Working Certificate).<br/>
        &#9744; <strong>PwBD Protection:</strong> Person with Benchmark Disability seeking accessible posting (Attach Disability Certificate).
      </div>
      <p>It is requested that my mutual transfer proposal be processed and forwarded on priority in accordance with extant Railway Board instructions.</p>
      <div class="sig-grid">
        <div class="sig-cell">Controlling Officer Forwarded</div>
        <div class="sig-cell"><strong>Employee Signature</strong><br/>${v(a.name, '')} (${v(a.hrmsId, '')})<br/>Mob: ${v(a.mobile, '')}</div>
      </div>
    `;
  }, [selectedDoc, lang, empA, empB, empC, todayStr]);

  const handlePrintPdf = () => {
    openPrintableDocument(activeDoc.title, generatedHtml);
    toast.success('Opened print preview — choose "Save as PDF".');
  };

  const handleDownloadWord = () => {
    const docContent = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(activeDoc.title)}</title><style>body{font-family:Arial,sans-serif;font-size:12pt;line-height:1.5}table{border-collapse:collapse;width:100%}th,td{border:1px solid #333;padding:6px}</style></head><body>${generatedHtml}</body></html>`;
    const blob = new Blob([docContent], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedDoc}_${empA.hrmsId || 'railmatch'}.doc`;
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

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="glass-layer-1 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#0A2E2E] dark:bg-teal-500 text-[#FBF8F3] dark:text-[#061D1D] flex items-center justify-center shrink-0">
            <FileCheck2 size={24} />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A2E2E] dark:text-[#F4F1EA]">
              Official Forms &amp; Proformas Studio
            </h1>
            <p className="text-xs sm:text-sm text-[#5C625F] dark:text-[#98A29E] mt-0.5">
              7 ready-to-print Indian Railways mutual transfer applications, undertakings &amp; Annexure-A proformas — export directly to A4 PDF or Word
            </p>
          </div>
        </div>
        <div className="flex gap-1.5 glass-chip p-1 rounded-xl self-start">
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

      {/* Document Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {DOC_LIST.map((doc) => {
          const Icon = doc.icon;
          const active = selectedDoc === doc.id;
          return (
            <button
              key={doc.id}
              type="button"
              onClick={() => setSelectedDoc(doc.id)}
              className={cn(
                'text-left p-4 rounded-2xl border transition-colors cursor-pointer space-y-1.5',
                active
                  ? 'obsidian-vault text-[#F4F1EA] border-transparent'
                  : 'glass-porcelain text-[#141C1B] dark:text-[#F4F1EA] hover:border-[#0D6B5E]/40'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon size={17} className={active ? 'text-amber-300' : 'text-[#0D6B5E] dark:text-teal-400'} />
                <span className={cn('font-mono text-[9px] font-bold px-2 py-0.5 rounded-full', active ? 'bg-white/15 text-teal-200' : 'bg-[#E4F2ED] text-[#0A2E2E] dark:bg-teal-950 dark:text-teal-300')}>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Inputs */}
        <div className="lg:col-span-5 space-y-4">
          <EmployeeFormBox title="Employee A (Your Details)" fields={empA} onChange={setEmpA} accent="emerald" />
          <EmployeeFormBox title="Employee B (Partner Details)" fields={empB} onChange={setEmpB} accent="amber" />
          {selectedDoc === 'chain_3way' && (
            <EmployeeFormBox title="Employee C (3rd Chain Partner)" fields={empC} onChange={setEmpC} accent="teal" />
          )}
        </div>

        {/* Live A4 Preview + Export Actions */}
        <div className="lg:col-span-7 space-y-3 lg:sticky lg:top-24">
          <div className="flex flex-wrap items-center justify-between gap-2 glass-layer-1 rounded-2xl p-3">
            <div className="text-xs font-bold text-[#0A2E2E] dark:text-teal-300 px-2 truncate">
              {lang === 'hi' ? activeDoc.titleHi : activeDoc.title}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyPlain}
                className="glass-chip px-3 py-1.5 rounded-xl text-xs font-bold text-[#141C1B] dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadWord}
                className="glass-chip px-3 py-1.5 rounded-xl text-xs font-bold text-[#0A2E2E] dark:text-teal-300 flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={13} /> Word (.doc)
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                className="btn-shimmer px-4 py-1.5 rounded-xl bg-[#0A2E2E] hover:bg-[#072222] dark:bg-teal-500 text-white dark:text-[#061D1D] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={14} /> Export / Print PDF
              </button>
            </div>
          </div>

          <div
            className="bg-white text-slate-900 rounded-2xl border border-slate-300 shadow-md p-6 sm:p-8 text-xs leading-relaxed overflow-x-auto max-h-[720px] overflow-y-auto custom-scrollbar"
            style={{ fontFamily: "'Noto Sans Devanagari', Arial, sans-serif" }}
            dangerouslySetInnerHTML={{
              __html: `<style>
                .gov-header{text-align:center;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px}
                .gov-header h1{font-size:14px;font-weight:800;margin:0;text-transform:uppercase}
                .gov-header .sub{font-size:10.5px;color:#475569;margin-top:2px;font-weight:600}
                .to-block{margin:10px 0;font-size:11.5px}
                .subject{font-weight:700;margin:8px 0;padding:6px 10px;background:#f8fafc;border-left:3px solid #0f172a}
                .proforma-table{width:100%;border-collapse:collapse;margin:10px 0;font-size:11px}
                .proforma-table th,.proforma-table td{border:1px solid #475569;padding:5px 7px;text-align:left;vertical-align:top}
                .proforma-table th{background:#f1f5f9;font-weight:700}
                .photo-row{display:flex;justify-content:space-between;gap:12px;margin:10px 0}
                .photo-box{width:92px;height:100px;border:1px dashed #64748b;display:flex;align-items:center;justify-content:center;text-align:center;font-size:9px;color:#475569;padding:4px;flex-shrink:0}
                .box{border:1px solid #94a3b8;padding:9px 11px;border-radius:6px;margin-top:10px;background:#f8fafc;font-size:11px}
                .endorsement-box{border:1px solid #475569;padding:10px;margin-top:12px;font-size:11px}
                .sig-grid{margin-top:20px;display:grid;grid-template-columns:repeat(2,1fr);gap:20px;font-size:11px}
                .sig-grid-3{margin-top:20px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px;font-size:10.5px}
                .sig-cell{border-top:1px solid #0f172a;padding-top:4px;margin-top:26px;text-align:center}
              </style>${generatedHtml}`,
            }}
          />
        </div>
      </div>
    </div>
  );
}

function EmployeeFormBox({
  title,
  fields,
  onChange,
  accent,
}: {
  title: string;
  fields: EmpFields;
  onChange: (next: EmpFields) => void;
  accent: 'emerald' | 'amber' | 'teal';
}) {
  const set = (key: keyof EmpFields) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...fields, [key]: e.target.value });

  const dotClass = accent === 'emerald' ? 'bg-emerald-500' : accent === 'amber' ? 'bg-amber-500' : 'bg-teal-500';

  return (
    <div className="glass-porcelain rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2 text-xs font-extrabold text-[#0A2E2E] dark:text-[#F4F1EA]">
        <span className={cn('w-2 h-2 rounded-full', dotClass)} />
        {title}
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <input value={fields.name} onChange={set('name')} placeholder="Full Name" className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none" />
        <input value={fields.fatherName} onChange={set('fatherName')} placeholder="Father's Name" className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none" />
        <input value={fields.hrmsId} onChange={set('hrmsId')} placeholder="HRMS ID" className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none uppercase font-mono" />
        <input value={fields.pfNumber} onChange={set('pfNumber')} placeholder="PF / NPS No." className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none" />
        <input value={fields.post} onChange={set('post')} placeholder="Post (e.g. ALP)" className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none" />
        <input value={fields.department} onChange={set('department')} placeholder="Department" className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none" />
        <input value={fields.gradePay} onChange={set('gradePay')} placeholder="Grade Pay (e.g. 1900)" className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none font-mono" />
        <select value={fields.category} onChange={set('category')} className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none">
          <option value="UR">UR</option>
          <option value="OBC">OBC</option>
          <option value="SC">SC</option>
          <option value="ST">ST</option>
          <option value="EWS">EWS</option>
        </select>
        <input value={fields.zone} onChange={set('zone')} placeholder="Zone (e.g. NWR)" className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none" />
        <input value={fields.division} onChange={set('division')} placeholder="Division (e.g. Jaipur)" className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none" />
        <input value={fields.station} onChange={set('station')} placeholder="Station" className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none" />
        <input value={fields.mobile} onChange={set('mobile')} placeholder="Mobile No." className="px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none font-mono" />
        <input value={fields.quarterNo} onChange={set('quarterNo')} placeholder="Quarter No. / None" className="col-span-2 px-2.5 py-2 rounded-lg bg-[#F7F2EA]/70 dark:bg-white/[0.05] border border-[#0A2E2E]/10 dark:border-white/10 outline-none" />
      </div>
    </div>
  );
}
