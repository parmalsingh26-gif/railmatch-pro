import { RailwayRuleEngine, type MasterProfile } from './src/railwayRuleEngine';

export interface EmployeeData {
  id: string;
  category: 'UR' | 'OBC' | 'SC' | 'ST' | 'EWS';
  recruitmentType: 'Direct Recruitment (RRB/RRC)' | 'Promotee' | 'Compassionate Ground (CG)' | 'Sports Quota' | 'Cultural Quota';
  educationalQualifications: string[];
  department?: string;
  medicalCategory?: 'A1' | 'A2' | 'A3' | 'B1' | 'B2' | 'C1' | 'C2';
  initialAppointment: {
    gradePay: string;
    post: string;
    department?: string;
  };
  currentStatus: {
    gradePay: string;
    post: string;
    isPromoted: boolean;
  };
  probationCompleted: boolean;
  isPwBD: boolean;
}

export interface EligibilityResult {
  eligible: boolean;
  requiresReversion: boolean;
  reversionDetails: {
    message: string;
    revertToGP: string;
    userAffect: string;
  } | null;
  issues: string[];
  warnings: string[];
  breakdown: Array<{ rule: string; status: 'Pass' | 'Fail' | 'Warning' | 'Fail (Reversion Required)'; rbe: string; message: string }>;
  compatibilityScore: number;
}

function toMasterProfile(u: EmployeeData): MasterProfile {
  return {
    id: u.id,
    name: u.id,
    category: u.category || 'UR',
    isPwBD: Boolean(u.isPwBD),
    medicalCategory: u.medicalCategory || 'B1',
    educationalQualifications: u.educationalQualifications || [],
    initialAppointment: {
      gradePay: u.initialAppointment?.gradePay || u.currentStatus?.gradePay || '1800',
      post: u.initialAppointment?.post || u.currentStatus?.post || '',
      department: u.initialAppointment?.department || u.department || 'Operating (Traffic)',
      recruitmentType: u.recruitmentType || 'Direct Recruitment (RRB/RRC)',
    },
    currentStatus: {
      gradePay: u.currentStatus?.gradePay || u.initialAppointment?.gradePay || '1800',
      post: u.currentStatus?.post || u.initialAppointment?.post || '',
      isPromoted: Boolean(u.currentStatus?.isPromoted),
    },
    probationCompleted: u.probationCompleted ?? true,
  };
}

export function checkAdvancedEligibility(userA: EmployeeData, userB: EmployeeData): EligibilityResult {
  const evaluated = RailwayRuleEngine.evaluateMatch(toMasterProfile(userA), toMasterProfile(userB));

  const issues = evaluated.results
    .filter((r) => !r.passed && r.severity === 'block')
    .map((r) => `${r.ruleName}: ${r.message}`);

  const warnings = evaluated.results
    .filter((r) => r.severity === 'warning')
    .map((r) => `${r.ruleName}: ${r.message}`);

  const breakdown = evaluated.results.map((r) => ({
    rule: r.ruleName,
    status:
      r.severity === 'block'
        ? ('Fail' as const)
        : r.severity === 'reversion'
          ? ('Fail (Reversion Required)' as const)
          : r.severity === 'warning'
            ? ('Warning' as const)
            : ('Pass' as const),
    rbe: r.rbe_reference,
    message: r.message,
  }));

  const reversionDetails = evaluated.reversionDetails
    ? {
        message: evaluated.reversionDetails.message,
        revertToGP: evaluated.reversionDetails.revertToGPA || evaluated.reversionDetails.revertToGPB || '',
        userAffect: evaluated.reversionDetails.affectedUsers.join(' & '),
      }
    : null;

  return {
    eligible: evaluated.isEligible,
    requiresReversion: evaluated.requiresReversion,
    reversionDetails,
    issues,
    warnings,
    breakdown,
    compatibilityScore: evaluated.compatibilityScore,
  };
}
