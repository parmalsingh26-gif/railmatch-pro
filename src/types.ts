import type { MedicalCategory, RecruitmentType, SocialCategory } from './data/railwayMasterData';

export interface UserProfileData {
  _id: string;
  hrmsId: string;
  name: string;
  mobile: string;
  status: 'Pending Verification' | 'Verified' | 'Suspended' | 'Imported';
  isVerified: boolean;
  role: 'user' | 'admin';
  recruitmentType?: RecruitmentType;
  medicalCategory?: MedicalCategory;
  appointedAgainstCategory?: SocialCategory;
  educationalQualifications?: string[];
  initialAppointment?: {
    date?: string;
    gradePay?: string;
    post?: string;
    department?: string;
  };
  isPwBD?: boolean;
  spouseGround?: boolean;
  hasQuarters?: boolean;
  hasPendingVigilanceOrDAR?: boolean;
  preferredWorkspace?: 'mutual' | 'ta' | 'office';
  createdAt?: string;
}

export interface TransferRequestData {
  _id: string;
  userId?: string;
  zone: string;
  division: string;
  station: string;
  department: string;
  post: string;
  gradePay: string;
  category: SocialCategory;
  wantedZones: string[];
  wantedDivisions: string[];
  wantedStations: string[];
  isActive: boolean;
  probationCompleted: boolean;
  currentStatus?: {
    isPromoted: boolean;
  };
}

export interface Employee {
  id: string;
  userId?: string;
  hrmsId: string;
  name: string;
  zone: string;
  division: string;
  station?: string;
  department: string;
  post?: string;
  gradePay: string;
  category: SocialCategory;
  medicalCategory?: MedicalCategory;
  recruitmentType?: RecruitmentType;
  isVerified?: boolean;
  listingType?: 'hrms' | 'pool';
  contactMobile?: string;
  wantedZones: string[];
  wantedDivisions?: string[];
  wantedStations?: string[];
  avatar?: string;
}

export interface MatchCycle {
  id: string;
  cycle: Employee[];
  type: '2-way' | '3-way' | '4-way';
  matchScore: number;
  locationMatchType?: 'exact' | 'zone' | 'nearby';
  isEligible?: boolean;
  requiresReversion?: boolean;
  summary?: string;
  edgeEvaluations?: Array<{
    fromHrmsId: string;
    toHrmsId: string;
    score: number;
    isEligible: boolean;
    requiresReversion: boolean;
    locationTier?: 'exact_station' | 'exact_division' | 'zone_open' | 'nearby_division';
  }>;
}
