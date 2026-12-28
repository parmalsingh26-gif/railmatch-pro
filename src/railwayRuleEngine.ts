import {
  MEDICAL_CATEGORIES,
  evaluatePostCadreCompatibility,
  normalizeDepartment,
  type MedicalCategory,
  type RecruitmentType,
  type SocialCategory,
} from './data/railwayMasterData';

export interface MasterProfile {
  id?: string;
  hrmsId?: string;
  name?: string;
  category: SocialCategory;
  appointedAgainstCategory?: SocialCategory;
  isPwBD: boolean;
  spouseGround?: boolean;
  medicalCategory: MedicalCategory;
  postRequiredMedicalCategory?: MedicalCategory;
  educationalQualifications: string[];
  initialAppointment: {
    date?: Date | string;
    gradePay: string;
    post: string;
    department: string;
    recruitmentType: RecruitmentType;
  };
  currentStatus: {
    gradePay: string;
    post: string;
    dateOfPromotion?: Date | string | null;
    isPromoted: boolean;
  };
  cadre?: {
    lienMaintained: boolean;
    division: string;
    zone: string;
  };
  probationCompleted: boolean;
  serviceYearsCompleted?: number;
  hasQuarters?: boolean;
  hasPendingVigilanceOrDAR?: boolean;
  previousMutualTransferDate?: Date | string | null;
  tenureStatus?: {
    isNFRegion: boolean;
    yearsCompleted: number;
    requiredYears?: number;
  };
  wantedZones?: string[];
}

export interface RuleResult {
  ruleId: string;
  ruleName: string;
  passed: boolean;
  severity: 'pass' | 'warning' | 'reversion' | 'block';
  message: string;
  rbe_reference: string;
  isWarning: boolean;
}

export interface EvaluationResult {
  isEligible: boolean;
  compatibilityScore: number;
  results: RuleResult[];
  requiresReversion: boolean;
  reversionDetails: {
    affectedUsers: Array<'A' | 'B'>;
    message: string;
    revertToGPA?: string;
    revertToGPB?: string;
  } | null;
  summary: string;
  seniorityNote: string;
}

const TECHNICAL_DR_QUALIFICATIONS = ['iti', 'act apprentice', 'diploma', 'b.tech', 'be', 'engineering'];
const MIN_TECHNICAL_DR_GP = 1900;

function gpNumeric(gp: string): number {
  const num = parseInt(String(gp || '0').replace(/[^0-9]/g, ''), 10);
  return Number.isNaN(num) ? 0 : num;
}

function yearsSince(date?: Date | string | null): number | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return (Date.now() - d.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
}

function effectiveRosterCategory(profile: MasterProfile): SocialCategory {
  if (profile.appointedAgainstCategory === 'UR') return 'UR';
  return profile.appointedAgainstCategory || profile.category;
}

function hasTechnicalDRQualification(quals: string[] = []): boolean {
  return quals.some((q) => {
    const norm = String(q || '').trim().toLowerCase();
    return TECHNICAL_DR_QUALIFICATIONS.some((req) => norm.includes(req));
  });
}

function isTechnicalPost(post: string, department: string): boolean {
  const combined = `${post || ''} ${department || ''}`.toLowerCase();
  const nonTechKeywords = ['clerk', 'office', 'stenographer', 'commercial', 'tc', 'tte', 'ecrc', 'accounts', 'jaa', 'personnel', 'welfare', 'guard', 'train manager', 'pointsman'];
  if (nonTechKeywords.some((kw) => combined.includes(kw))) return false;
  const techKeywords = ['tech', 'engineer', 'je', 'sse', 'alp', 'loco', 'esm', 'tcm', 'signal', 'telecom', 'fitter', 'welder', 'electrician', 'maintainer', 'artisan'];
  return techKeywords.some((kw) => combined.includes(kw));
}

function normalizePostName(post: string): string {
  return String(post || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export class RailwayRuleEngine {
  public static evaluateMatch(userA: MasterProfile, userB: MasterProfile): EvaluationResult {
    const results: RuleResult[] = [];
    let score = 100;
    let isEligible = true;
    let requiresReversion = false;
    const affectedForReversion: Array<'A' | 'B'> = [];

    const deptA = normalizeDepartment(userA.initialAppointment?.department || '');
    const deptB = normalizeDepartment(userB.initialAppointment?.department || '');
    const gpA = String(userA.currentStatus?.gradePay || userA.initialAppointment?.gradePay || '0');
    const gpB = String(userB.currentStatus?.gradePay || userB.initialAppointment?.gradePay || '0');
    const postA = userA.currentStatus?.post || userA.initialAppointment?.post || '';
    const postB = userB.currentStatus?.post || userB.initialAppointment?.post || '';

    // 1. Official Post-to-Post Cadre & Department Equivalence (IREM Para 226, RBE 08/2019, 28/2018, 99/2018, 67/2025)
    const cadreCheck = evaluatePostCadreCompatibility(
      { post: postA, department: deptA, gradePay: gpA },
      { post: postB, department: deptB, gradePay: gpB }
    );

    if (!cadreCheck.allowed) {
      results.push({
        ruleId: 'department',
        ruleName: 'Post & Cadre Equivalence',
        passed: false,
        severity: 'block',
        message: cadreCheck.reason,
        rbe_reference: cadreCheck.ruleRef,
        isWarning: false,
      });
      isEligible = false;
      score -= 45;
    } else if (cadreCheck.tier === 'level1_rbe99') {
      results.push({
        ruleId: 'department',
        ruleName: 'Post & Cadre Equivalence (Level-1)',
        passed: true,
        severity: 'warning',
        message: cadreCheck.reason,
        rbe_reference: cadreCheck.ruleRef,
        isWarning: true,
      });
      score -= 8;
    } else if (cadreCheck.tier === 'subtrade_verify') {
      results.push({
        ruleId: 'department',
        ruleName: 'Post & Cadre Equivalence',
        passed: true,
        severity: 'warning',
        message: cadreCheck.reason,
        rbe_reference: cadreCheck.ruleRef,
        isWarning: true,
      });
      score -= 10;
    } else {
      results.push({
        ruleId: 'department',
        ruleName: 'Post & Cadre Equivalence',
        passed: true,
        severity: 'pass',
        message: cadreCheck.reason,
        rbe_reference: cadreCheck.ruleRef,
        isWarning: false,
      });
    }

    // 2. Pay Level / Grade Pay Alignment
    if (gpA !== gpB) {
      const diff = Math.abs(gpNumeric(gpA) - gpNumeric(gpB));
      results.push({
        ruleId: 'grade_pay',
        ruleName: 'Pay Level / Grade Pay Parity',
        passed: false,
        severity: 'block',
        message: `Pay Level mismatch (GP ₹${gpA} vs GP ₹${gpB}). Mutual transfer requires identical substantive Grade Pay / Pay Level, unless the higher-grade employee agrees to revert to the lower direct-recruitment grade.`,
        rbe_reference: 'IREM Vol-I Para 226 & RBE 134/2007',
        isWarning: false,
      });
      isEligible = false;
      score -= diff >= 1000 ? 35 : 25;
    } else {
      results.push({
        ruleId: 'grade_pay',
        ruleName: 'Pay Level / Grade Pay Parity',
        passed: true,
        severity: 'pass',
        message: `Identical Pay Level / Grade Pay (GP ₹${gpA}).`,
        rbe_reference: 'IREM Vol-I Para 226',
        isWarning: false,
      });
    }

    // 3. Reservation Roster / Community Rule (RBE 131/2017, 22/2018, 08/2019)
    const rosterA = effectiveRosterCategory(userA);
    const rosterB = effectiveRosterCategory(userB);
    const isSameRoster =
      rosterA === rosterB ||
      (['UR', 'OBC', 'EWS'].includes(rosterA) && ['UR', 'OBC', 'EWS'].includes(rosterB));

    if (rosterA === rosterB) {
      results.push({
        ruleId: 'roster',
        ruleName: 'Reservation Roster & Community',
        passed: true,
        severity: 'pass',
        message: `Same roster category (${rosterA}). Mutual exchange preserves reservation roster points.`,
        rbe_reference: 'RBE No. 131/2017 & 22/2018',
        isWarning: false,
      });
    } else if (['UR', 'OBC', 'EWS'].includes(rosterA) && ['UR', 'OBC', 'EWS'].includes(rosterB)) {
      results.push({
        ruleId: 'roster',
        ruleName: 'Reservation Roster & Community',
        passed: true,
        severity: 'warning',
        message: `Cross-category (${userA.category} ↔ ${userB.category}) within UR/OBC/EWS roster. Generally permitted only when roster points remain balanced — confirm against DR/PR reservation register of both divisions.`,
        rbe_reference: 'RBE No. 131/2017 & 08/2019',
        isWarning: true,
      });
      score -= 8;
    } else {
      // SC/ST involved with different roster category
      results.push({
        ruleId: 'roster',
        ruleName: 'Reservation Roster & Community',
        passed: false,
        severity: 'block',
        message: `Roster restriction: ${rosterA} and ${rosterB} employees cannot normally swap mutual transfer points because it disturbs SC/ST reservation rosters (exception: if SC/ST employee was recruited on own merit against an UR vacancy, mark "Appointed Against Category = UR").`,
        rbe_reference: 'RBE No. 131/2017 & 22/2018',
        isWarning: false,
      });
      isEligible = false;
      score -= 30;
    }

    // 4. Direct Recruitment Qualification & Reversion Check (RBE 134/2007, 21/2014)
    const checkNeedsReversion = (u1: MasterProfile, u2: MasterProfile) => {
      const u1IsPromotee = u1.currentStatus?.isPromoted || u1.initialAppointment?.recruitmentType === 'Promotee';
      const u2IsDirect = u2.initialAppointment?.recruitmentType === 'Direct Recruitment (RRB/RRC)' && !u2.currentStatus?.isPromoted;
      if (!u1IsPromotee || !u2IsDirect) return false;
      const g1 = gpNumeric(u1.currentStatus?.gradePay || u1.initialAppointment?.gradePay);
      const g2 = gpNumeric(u2.currentStatus?.gradePay || u2.initialAppointment?.gradePay);
      if (g1 !== g2 || g1 < MIN_TECHNICAL_DR_GP) return false;
      const initialG1 = gpNumeric(u1.initialAppointment?.gradePay);
      if (initialG1 >= g1) return false;
      const tech = isTechnicalPost(u1.currentStatus?.post || '', deptA);
      if (!tech) return false;
      return !hasTechnicalDRQualification(u1.educationalQualifications);
    };

    const aNeedsReversion = checkNeedsReversion(userA, userB);
    const bNeedsReversion = checkNeedsReversion(userB, userA);

    if (aNeedsReversion || bNeedsReversion) {
      requiresReversion = true;
      if (aNeedsReversion) affectedForReversion.push('A');
      if (bNeedsReversion) affectedForReversion.push('B');
      const parts: string[] = [];
      if (aNeedsReversion) {
        parts.push(`${userA.name || 'Employee A'} (Promotee) lacks Direct Recruitment technical qualification (ITI/Act Apprentice/Diploma/B.Tech) for GP ₹${gpA} and must accept reversion to GP ₹${userA.initialAppointment.gradePay}`);
      }
      if (bNeedsReversion) {
        parts.push(`${userB.name || 'Employee B'} (Promotee) lacks Direct Recruitment technical qualification (ITI/Act Apprentice/Diploma/B.Tech) for GP ₹${gpB} and must accept reversion to GP ₹${userB.initialAppointment.gradePay}`);
      }
      results.push({
        ruleId: 'reversion',
        ruleName: 'Educational Qualification & Reversion',
        passed: false,
        severity: 'reversion',
        message: `${parts.join('; ')}. Proceeding requires written reversion consent.`,
        rbe_reference: 'RBE No. 134/2007 & 21/2014',
        isWarning: true,
      });
      score -= 18;
    } else {
      results.push({
        ruleId: 'reversion',
        ruleName: 'Educational Qualification & Reversion',
        passed: true,
        severity: 'pass',
        message: 'Educational qualifications align with recruitment rules; no grade reversion required.',
        rbe_reference: 'RBE No. 134/2007',
        isWarning: false,
      });
    }

    // 5. Medical Standard Compatibility (IRMM Vol-I) — higher standard satisfies lower post
    const aMed = MEDICAL_CATEGORIES.indexOf(userA.medicalCategory);
    const bMed = MEDICAL_CATEGORIES.indexOf(userB.medicalCategory);
    const aRequired = MEDICAL_CATEGORIES.indexOf(userA.postRequiredMedicalCategory || userA.medicalCategory);
    const bRequired = MEDICAL_CATEGORIES.indexOf(userB.postRequiredMedicalCategory || userB.medicalCategory);

    if (aMed === -1 || bMed === -1) {
      results.push({
        ruleId: 'medical',
        ruleName: 'Medical Standards Compatibility',
        passed: true,
        severity: 'warning',
        message: 'Medical category not specified for one or both profiles. Update medical class (A1–C2) to verify safety post fitness.',
        rbe_reference: 'IRMM Vol-I',
        isWarning: true,
      });
      score -= 5;
    } else if (aMed > bRequired || bMed > aRequired) {
      const reasons: string[] = [];
      if (aMed > bRequired) {
        reasons.push(`${userA.name || 'Employee A'} (${userA.medicalCategory}) does not meet ${userB.name || 'Employee B'}'s post standard (${MEDICAL_CATEGORIES[bRequired]})`);
      }
      if (bMed > aRequired) {
        reasons.push(`${userB.name || 'Employee B'} (${userB.medicalCategory}) does not meet ${userA.name || 'Employee A'}'s post standard (${MEDICAL_CATEGORIES[aRequired]})`);
      }
      results.push({
        ruleId: 'medical',
        ruleName: 'Medical Standards Compatibility',
        passed: false,
        severity: 'block',
        message: `Medical mismatch: ${reasons.join('; ')}. Lower index is stricter (A1 > A2 > A3 > B1 > B2 > C1 > C2).`,
        rbe_reference: 'IRMM Vol-I & IREM Para 226',
        isWarning: false,
      });
      isEligible = false;
      score -= 30;
    } else {
      const exactSame = aMed === bMed;
      results.push({
        ruleId: 'medical',
        ruleName: 'Medical Standards Compatibility',
        passed: true,
        severity: exactSame ? 'pass' : 'warning',
        message: exactSame
          ? `Both employees meet medical category ${userA.medicalCategory}.`
          : `Compatible: higher medical standard satisfies the lower post requirement (${userA.medicalCategory} → post ${MEDICAL_CATEGORIES[bRequired]}, ${userB.medicalCategory} → post ${MEDICAL_CATEGORIES[aRequired]}). Subject to fresh PME if applicable.`,
        rbe_reference: 'IRMM Vol-I',
        isWarning: !exactSame,
      });
    }

    // 6. Probation Period Check
    if (!userA.probationCompleted || !userB.probationCompleted) {
      const pending = [
        !userA.probationCompleted ? userA.name || 'Employee A' : null,
        !userB.probationCompleted ? userB.name || 'Employee B' : null,
      ].filter(Boolean);
      results.push({
        ruleId: 'probation',
        ruleName: 'Probation & Confirmation Period',
        passed: false,
        severity: 'block',
        message: `${pending.join(' and ')} ${pending.length > 1 ? 'have' : 'has'} not completed the mandatory probation period (typically 2 years for DR). Mutual transfer is generally barred during probation.`,
        rbe_reference: 'IREM Vol-I Para 226 & MC-24',
        isWarning: false,
      });
      isEligible = false;
      score -= 25;
    } else {
      results.push({
        ruleId: 'probation',
        ruleName: 'Probation & Confirmation Period',
        passed: true,
        severity: 'pass',
        message: 'Both employees have completed probation and are eligible to apply.',
        rbe_reference: 'IREM Vol-I Para 226',
        isWarning: false,
      });
    }

    // 7. Sports / Cultural / Compassionate Quota Restrictions
    const specialQuotaUsers: string[] = [];
    for (const [label, u] of [[userA.name || 'Employee A', userA], [userB.name || 'Employee B', userB]] as const) {
      const rt = u.initialAppointment?.recruitmentType;
      if (rt === 'Sports Quota' || rt === 'Cultural Quota') {
        const yrs = u.serviceYearsCompleted ?? yearsSince(u.initialAppointment?.date) ?? 0;
        if (yrs < 5) {
          specialQuotaUsers.push(`${label} (${rt}, ${yrs.toFixed(1)}y < 5y min)`);
        }
      }
    }
    if (specialQuotaUsers.length > 0) {
      results.push({
        ruleId: 'quota',
        ruleName: 'Sports / Cultural Quota Lock-in',
        passed: false,
        severity: 'block',
        message: `Restricted: ${specialQuotaUsers.join(', ')}. Sports/Cultural Quota recruits normally require minimum 5 years of service and GM special approval.`,
        rbe_reference: 'RBE No. 10/2018',
        isWarning: false,
      });
      isEligible = false;
      score -= 35;
    }

    if (
      userA.initialAppointment?.recruitmentType === 'Compassionate Ground (CG)' ||
      userB.initialAppointment?.recruitmentType === 'Compassionate Ground (CG)'
    ) {
      results.push({
        ruleId: 'cg_note',
        ruleName: 'Compassionate Ground (CG) Advisory',
        passed: true,
        severity: 'warning',
        message: 'One or both employees were appointed on Compassionate Ground. Confirm completion of mandatory training, probation, and any unit-specific lock-in period.',
        rbe_reference: 'Master Circular No. 16 & IREM Para 226',
        isWarning: true,
      });
      score -= 3;
    }

    // 8. Vigilance / D&AR Clearance
    if (userA.hasPendingVigilanceOrDAR || userB.hasPendingVigilanceOrDAR) {
      results.push({
        ruleId: 'vigilance',
        ruleName: 'Vigilance & D&AR Clearance',
        passed: false,
        severity: 'block',
        message: 'Mutual transfer cannot be relieved while a pending vigilance, SPE, or major-penalty D&AR proceeding exists.',
        rbe_reference: 'RBE No. 203/2019 & MC-24',
        isWarning: false,
      });
      isEligible = false;
      score -= 30;
    } else {
      results.push({
        ruleId: 'vigilance',
        ruleName: 'Vigilance & D&AR Clearance',
        passed: true,
        severity: 'pass',
        message: 'No pending vigilance or D&AR proceedings declared.',
        rbe_reference: 'RBE No. 203/2019',
        isWarning: false,
      });
    }

    // 9. NF Railway / Hard Tenure Check
    for (const [label, u] of [[userA.name || 'Employee A', userA], [userB.name || 'Employee B', userB]] as const) {
      if (u.tenureStatus?.isNFRegion) {
        const reqYears = u.tenureStatus.requiredYears ?? 5;
        if (u.tenureStatus.yearsCompleted < reqYears) {
          results.push({
            ruleId: `tenure_${label}`,
            ruleName: 'NFR / Hard Tenure Posting Rule',
            passed: true,
            severity: 'warning',
            message: `${label} has completed ${u.tenureStatus.yearsCompleted} of ${reqYears} required years in NF/hard tenure region. Early transfer requires special GM/Railway Board relaxation.`,
            rbe_reference: 'RBE No. 05/2019',
            isWarning: true,
          });
          score -= 10;
        }
      }
    }

    // 10. Previous Mutual Transfer Cooling-off
    for (const [label, u] of [[userA.name || 'Employee A', userA], [userB.name || 'Employee B', userB]] as const) {
      const yrs = yearsSince(u.previousMutualTransferDate);
      if (yrs !== null && yrs < 2) {
        results.push({
          ruleId: `cooling_${label}`,
          ruleName: 'Previous Transfer Cooling-off',
          passed: true,
          severity: 'warning',
          message: `${label} had a previous mutual transfer ${yrs.toFixed(1)} years ago. Divisions may verify minimum service cooling-off before granting fresh NOC.`,
          rbe_reference: 'IREM Vol-I Para 226',
          isWarning: true,
        });
        score -= 5;
      }
    }

    // 11. Quarters & PwBD / Spouse Priority Advisories
    if (userA.hasQuarters || userB.hasQuarters) {
      results.push({
        ruleId: 'quarters',
        ruleName: 'Railway Quarters Clearance',
        passed: true,
        severity: 'warning',
        message: 'Railway quarters allotted to one or both employees. Vacation report / NOC from Housing Committee (and optional quarters swap request) required prior to relieving.',
        rbe_reference: 'RBE Housing Guidelines',
        isWarning: true,
      });
    }

    if (userA.isPwBD || userB.isPwBD || userA.spouseGround || userB.spouseGround) {
      const tags = [
        userA.isPwBD || userB.isPwBD ? 'PwBD (RPwD Act)' : null,
        userA.spouseGround || userB.spouseGround ? 'Spouse Ground (RBE 23/2010)' : null,
      ].filter(Boolean);
      results.push({
        ruleId: 'priority',
        ruleName: 'Priority Processing Advisory',
        passed: true,
        severity: 'pass',
        message: `Eligible for priority consideration under ${tags.join(' & ')}. Attach supporting certificates with HRMS mutual transfer application.`,
        rbe_reference: 'RPwD Act 2016 / RBE 23/2010',
        isWarning: false,
      });
      score = Math.min(100, score + 3);
    }

    // 12. Bottom Seniority & No-Backtracking Rule (always appended)
    const seniorityNote =
      'Both employees accept bottom seniority in the new unit (or date of joining of the junior-most of the two). Under RBE 131/2017 & 08/2019, once both employees consent and orders are issued, backtracking/withdrawal is strictly prohibited.';
    results.push({
      ruleId: 'seniority',
      ruleName: 'Bottom Seniority & No-Withdrawal Rule',
      passed: true,
      severity: 'warning',
      message: seniorityNote,
      rbe_reference: 'RBE No. 131/2017 & 08/2019',
      isWarning: true,
    });

    const finalScore = Math.max(0, Math.min(100, Math.round(score)));
    const reversionDetails = requiresReversion
      ? {
          affectedUsers: affectedForReversion,
          revertToGPA: aNeedsReversion ? userA.initialAppointment.gradePay : undefined,
          revertToGPB: bNeedsReversion ? userB.initialAppointment.gradePay : undefined,
          message: `Reversion consent required for Employee ${affectedForReversion.join(' & ')} before HRMS submission.`,
        }
      : null;

    const summary = isEligible
      ? requiresReversion
        ? 'Eligible subject to written reversion consent and Personnel Branch NOC.'
        : 'Eligible for mutual transfer subject to division HRMS & Personnel Branch verification.'
      : 'Currently blocked by one or more mandatory Railway Board rules. Review failed checks below.';

    return {
      isEligible,
      compatibilityScore: finalScore,
      results,
      requiresReversion,
      reversionDetails,
      summary,
      seniorityNote,
    };
  }
}
