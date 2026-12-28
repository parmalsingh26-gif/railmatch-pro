import { RailwayRuleEngine, type MasterProfile } from '../../railwayRuleEngine';
import {
  NEARBY_ZONES_MAP,
  areDivisionsNearby,
  evaluatePostCadreCompatibility,
  findZoneByDivision,
  getAllZonesForDivision,
  getDivisionsForZone,
  getNearbyDivisions,
  normalizeDepartment,
  resolvePostCadre,
  type MedicalCategory,
  type RecruitmentType,
  type SocialCategory,
} from '../../data/railwayMasterData';

export interface CandidateEmployee {
  id: string;
  userId: string;
  hrmsId: string;
  name: string;
  zone: string;
  division: string;
  station: string;
  department: string;
  post: string;
  gradePay: string;
  category: SocialCategory;
  appointedAgainstCategory?: SocialCategory;
  recruitmentType: RecruitmentType;
  medicalCategory: MedicalCategory;
  educationalQualifications: string[];
  probationCompleted: boolean;
  isPromoted: boolean;
  initialGradePay: string;
  initialPost: string;
  isPwBD: boolean;
  spouseGround: boolean;
  hasQuarters: boolean;
  hasPendingVigilanceOrDAR: boolean;
  isVerified: boolean;
  listingType?: 'hrms' | 'pool';
  contactMobile?: string;
  wantedZones: string[];
  wantedDivisions: string[];
  wantedStations: string[];
}

export type LocationFitTier = 'exact_station' | 'exact_division' | 'zone_open' | 'nearby_division' | 'none';

export interface ComputedMatchCycle {
  id: string;
  type: '2-way' | '3-way' | '4-way';
  matchScore: number;
  locationMatchType: 'exact' | 'zone' | 'nearby';
  isEligible: boolean;
  requiresReversion: boolean;
  summary: string;
  cycle: CandidateEmployee[];
  edgeEvaluations: Array<{
    fromHrmsId: string;
    toHrmsId: string;
    score: number;
    isEligible: boolean;
    requiresReversion: boolean;
    locationTier?: Exclude<LocationFitTier, 'none'>;
  }>;
}

function toMasterProfile(c: CandidateEmployee): MasterProfile {
  return {
    id: c.id,
    hrmsId: c.hrmsId,
    name: c.name,
    category: c.category,
    appointedAgainstCategory: c.appointedAgainstCategory,
    isPwBD: c.isPwBD,
    spouseGround: c.spouseGround,
    medicalCategory: c.medicalCategory,
    educationalQualifications: c.educationalQualifications,
    initialAppointment: {
      gradePay: c.initialGradePay || c.gradePay,
      post: c.initialPost || c.post,
      department: normalizeDepartment(c.department),
      recruitmentType: c.recruitmentType || 'Direct Recruitment (RRB/RRC)',
    },
    currentStatus: {
      gradePay: c.gradePay,
      post: c.post,
      isPromoted: c.isPromoted,
    },
    cadre: {
      lienMaintained: true,
      division: c.division,
      zone: c.zone,
    },
    probationCompleted: c.probationCompleted,
    hasQuarters: c.hasQuarters,
    hasPendingVigilanceOrDAR: c.hasPendingVigilanceOrDAR,
    wantedZones: c.wantedZones,
  };
}

export function evaluateLocationFit(
  seeker: CandidateEmployee,
  target: CandidateEmployee,
  allowNearby = false
): { tier: LocationFitTier; bonus: number } {
  const targetDivLow = (target.division || '').toLowerCase().trim();
  const targetStationUp = (target.station || '').toUpperCase().trim();
  const targetZones = new Set<string>([
    target.zone,
    ...getAllZonesForDivision(target.division),
  ]);

  const wantedDivs = (seeker.wantedDivisions || []).map((d) => d.trim()).filter(Boolean);
  const wantedStations = (seeker.wantedStations || []).map((s) => s.toUpperCase().trim()).filter(Boolean);

  // 1. Exact station match
  if (targetStationUp && targetStationUp !== 'UNSPECIFIED' && wantedStations.includes(targetStationUp)) {
    return { tier: 'exact_station', bonus: 6 };
  }

  // 2. Exact division match (handles dual-zone divisions via canonical match)
  const targetCanonDiv = findZoneByDivision(targetDivLow)?.division?.toLowerCase() || targetDivLow;
  const exactDivMatch = wantedDivs.some((wd) => {
    const wdLow = wd.toLowerCase();
    const wdCanon = findZoneByDivision(wdLow)?.division?.toLowerCase() || wdLow;
    return (
      wdCanon === targetCanonDiv ||
      (targetDivLow && (targetDivLow.includes(wdLow) || wdLow.includes(targetDivLow)))
    );
  });

  if (exactDivMatch) {
    return { tier: 'exact_division', bonus: 5 };
  }

  // 3. Zone match check (only enforce division exclusion when seeker actually listed divisions belonging to target's zone)
  const zoneMatch = seeker.wantedZones.some((wz) => targetZones.has(wz));
  if (zoneMatch) {
    if (wantedDivs.length > 0) {
      const targetZoneDivisions = new Set<string>();
      for (const z of targetZones) {
        for (const d of getDivisionsForZone(z)) targetZoneDivisions.add(d.toLowerCase());
      }
      const wantedInTargetZone = wantedDivs.filter((wd) => {
        const low = wd.toLowerCase();
        const canon = findZoneByDivision(low)?.division?.toLowerCase() || low;
        return (
          targetZoneDivisions.has(canon) ||
          Array.from(targetZoneDivisions).some((zd) => zd.includes(low) || low.includes(zd))
        );
      });

      if (wantedInTargetZone.length > 0) {
        // Seeker explicitly asked for a DIFFERENT division inside this zone
        if (allowNearby) {
          const isNearbyInsideSameZone = wantedInTargetZone.some((wd) => areDivisionsNearby(wd, target.division));
          if (isNearbyInsideSameZone) {
            return { tier: 'nearby_division', bonus: -8 };
          }
        }
        return { tier: 'none', bonus: 0 };
      }
    }
    return { tier: 'zone_open', bonus: 0 };
  }

  // 4. Cross-zone nearby division match (only when allowNearby === true)
  if (allowNearby) {
    if (wantedDivs.length > 0 && target.division && target.division !== 'Unspecified') {
      const nearAny = wantedDivs.some((wd) => areDivisionsNearby(wd, target.division));
      if (nearAny) return { tier: 'nearby_division', bonus: -8 };
    } else if (wantedDivs.length === 0) {
      const nearZone = seeker.wantedZones.some((wz) => (NEARBY_ZONES_MAP[wz] || []).includes(target.zone));
      if (nearZone) return { tier: 'nearby_division', bonus: -10 };
    }
  }

  return { tier: 'none', bonus: 0 };
}

export interface FindMatchesOptions {
  maxDepth?: number;
  maxResults?: number;
  rootUserId?: string;
  onlyEligible?: boolean;
  includeNearby?: boolean;
  minScore?: number;
  timeBudgetMs?: number;
}

/**
 * Bucketed, rule-validated cycle matchmaking algorithm.
 * Indexes candidates by (normalizedDepartment|gradePay|zone).
 * Supports exact station/division scoring, dual-zone hubs, and optional nearby expansion.
 */
export function findMatchCycles(
  employees: CandidateEmployee[],
  options: FindMatchesOptions = {}
): ComputedMatchCycle[] {
  const {
    maxDepth = 3,
    maxResults = 40,
    rootUserId,
    onlyEligible = false,
    includeNearby = false,
    minScore = 0,
    timeBudgetMs = 250,
  } = options;

  const deadline = Date.now() + timeBudgetMs;
  const clampedDepth = Math.max(2, Math.min(4, maxDepth));

  const bucketMap = new Map<string, CandidateEmployee[]>();
  const profileCache = new Map<string, MasterProfile>();
  const evalCache = new Map<string, ReturnType<typeof RailwayRuleEngine.evaluateMatch>>();

  const CROSS_DEPT_CADRES = new Set([
    'ALP_RUNNING',
    'CCTC_COMMERCIAL',
    'STATION_MASTER',
    'TRAIN_MANAGER',
    'RPF_SECURITY',
    'POINTSMAN',
    'TRACKMAN',
    'SECTION_CONTROLLER',
    'TRAINS_CLERK',
    'MEDICAL_NURSING',
    'MEDICAL_PHARMACIST',
  ]);

  const getBucketKeysForEmp = (emp: CandidateEmployee, zone: string): string[] => {
    const gp = String(emp.gradePay).trim();
    const z = String(zone).trim();
    // Level-1 (GP ₹1800) cross-department relaxation per RBE 99/2018 & RBE 67/2025
    if (gp === '1800') {
      return [`LEVEL1|1800|${z}`];
    }
    const cadre = resolvePostCadre(emp.post, emp.department, gp);
    const deptKey = `DEPT:${normalizeDepartment(emp.department)}|${gp}|${z}`;
    if (CROSS_DEPT_CADRES.has(cadre.cadreId)) {
      return [`CADRE:${cadre.cadreId}|${gp}|${z}`, deptKey];
    }
    return [deptKey];
  };

  for (const emp of employees) {
    const zonesForEmp = Array.from(new Set([emp.zone, ...getAllZonesForDivision(emp.division)]));
    for (const z of zonesForEmp) {
      for (const key of getBucketKeysForEmp(emp, z)) {
        let bucket = bucketMap.get(key);
        if (!bucket) {
          bucket = [];
          bucketMap.set(key, bucket);
        }
        bucket.push(emp);
      }
    }
    profileCache.set(emp.id, toMasterProfile(emp));
  }

  const getEdgeEval = (a: CandidateEmployee, b: CandidateEmployee) => {
    const pairKey = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
    let cached = evalCache.get(pairKey);
    if (!cached) {
      cached = RailwayRuleEngine.evaluateMatch(profileCache.get(a.id)!, profileCache.get(b.id)!);
      evalCache.set(pairKey, cached);
    }
    return cached;
  };

  const getCandidateZonesForSeeker = (emp: CandidateEmployee): string[] => {
    const zones = new Set<string>(emp.wantedZones);
    for (const wd of emp.wantedDivisions || []) {
      for (const z of getAllZonesForDivision(wd)) zones.add(z);
    }
    if (includeNearby) {
      for (const wd of emp.wantedDivisions || []) {
        for (const nd of getNearbyDivisions(wd)) zones.add(nd.zone);
      }
      for (const wz of emp.wantedZones) {
        for (const nz of NEARBY_ZONES_MAP[wz] || []) zones.add(nz);
      }
    }
    return Array.from(zones);
  };

  const neighborCache = new Map<string, CandidateEmployee[]>();
  const getNeighbors = (emp: CandidateEmployee): CandidateEmployee[] => {
    let cached = neighborCache.get(emp.id);
    if (cached) return cached;

    const scored: Array<{ emp: CandidateEmployee; bonus: number }> = [];
    const seen = new Set<string>();
    const searchZones = getCandidateZonesForSeeker(emp);

    for (const z of searchZones) {
      for (const key of getBucketKeysForEmp(emp, z)) {
        const bucket = bucketMap.get(key);
        if (!bucket) continue;
        for (const candidate of bucket) {
          if (candidate.id === emp.id || seen.has(candidate.id)) continue;
          // HARD GATE: Enforce official Indian Railways post-to-post cadre equivalence
          const cadreFit = evaluatePostCadreCompatibility(emp, candidate);
          if (!cadreFit.allowed) continue;
          const fit = evaluateLocationFit(emp, candidate, includeNearby);
          if (fit.tier === 'none') continue;
          const evaluation = getEdgeEval(emp, candidate);
          if (onlyEligible && !evaluation.isEligible) continue;
          seen.add(candidate.id);
          scored.push({ emp: candidate, bonus: fit.bonus + cadreFit.scoreDelta });
        }
      }
    }

    // Prioritize exact station & exact division candidates before capping branching factor
    scored.sort((a, b) => b.bonus - a.bonus);
    const results = scored.slice(0, 28).map((s) => s.emp);
    neighborCache.set(emp.id, results);
    return results;
  };

  const cycles: ComputedMatchCycle[] = [];
  const seenCycles = new Set<string>();

  const roots = rootUserId
    ? employees.filter((e) => e.userId === rootUserId)
    : employees.slice(0, 60);

  const recordCycle = (path: CandidateEmployee[]) => {
    const canonicalKey = path.map((p) => p.id).sort().join('|');
    if (seenCycles.has(canonicalKey)) return;
    seenCycles.add(canonicalKey);

    const edgeEvaluations = path.map((node, idx) => {
      const next = path[(idx + 1) % path.length];
      const ev = getEdgeEval(node, next);
      const fit = evaluateLocationFit(node, next, includeNearby);
      return {
        fromHrmsId: node.hrmsId,
        toHrmsId: next.hrmsId,
        score: Math.max(0, Math.min(100, ev.compatibilityScore + fit.bonus)),
        isEligible: ev.isEligible,
        requiresReversion: ev.requiresReversion,
        locationTier: fit.tier === 'none' ? undefined : fit.tier,
      };
    });

    const allEligible = edgeEvaluations.every((e) => e.isEligible);
    const anyReversion = edgeEvaluations.some((e) => e.requiresReversion);
    const anyNearby = edgeEvaluations.some((e) => e.locationTier === 'nearby_division');
    const allExact = edgeEvaluations.every(
      (e) => e.locationTier === 'exact_station' || e.locationTier === 'exact_division'
    );
    const locationMatchType: ComputedMatchCycle['locationMatchType'] = anyNearby
      ? 'nearby'
      : allExact
        ? 'exact'
        : 'zone';

    const avgEdgeScore = Math.round(
      edgeEvaluations.reduce((sum, e) => sum + e.score, 0) / edgeEvaluations.length
    );
    const typeBonus = path.length === 2 ? 0 : path.length === 3 ? -3 : -6;
    const verifiedRatio = path.filter((p) => p.isVerified).length / path.length;
    const finalScore = Math.max(0, Math.min(100, Math.round(avgEdgeScore + typeBonus + verifiedRatio * 2)));

    if (onlyEligible && !allEligible) return;
    if (finalScore < minScore) return;

    const cycleType: '2-way' | '3-way' | '4-way' =
      path.length === 2 ? '2-way' : path.length === 3 ? '3-way' : '4-way';

    let summary = 'All IREM core checks passed.';
    if (!allEligible) {
      summary = 'Has one or more rule restrictions — view breakdown before connecting.';
    } else if (anyReversion) {
      summary = 'Eligible subject to reversion consent.';
    } else if (locationMatchType === 'nearby') {
      summary = 'Includes a nearby/adjacent division — confirm commuting preference before applying.';
    } else if (locationMatchType === 'exact') {
      summary = 'Exact division match with all IREM core checks passed.';
    }

    cycles.push({
      id: canonicalKey,
      type: cycleType,
      matchScore: finalScore,
      locationMatchType,
      isEligible: allEligible,
      requiresReversion: anyReversion,
      summary,
      cycle: [...path],
      edgeEvaluations,
    });
  };

  const dfs = (current: CandidateEmployee, start: CandidateEmployee, path: CandidateEmployee[]) => {
    if (cycles.length >= maxResults * 2 || Date.now() > deadline) return;
    if (path.length > clampedDepth) return;

    // Always test direct cycle-close edge to `start` BEFORE branching cap
    if (path.length >= 2) {
      const closeFit = evaluateLocationFit(current, start, includeNearby);
      if (closeFit.tier !== 'none') {
        const closeEval = getEdgeEval(current, start);
        if (!onlyEligible || closeEval.isEligible) {
          recordCycle(path);
        }
      }
    }

    if (path.length >= clampedDepth) return;

    const neighbors = getNeighbors(current);
    for (const neighbor of neighbors) {
      if (cycles.length >= maxResults * 2 || Date.now() > deadline) return;
      if (neighbor.id === start.id) continue;
      if (!path.some((p) => p.id === neighbor.id)) {
        path.push(neighbor);
        dfs(neighbor, start, path);
        path.pop();
      }
    }
  };

  for (const root of roots) {
    if (Date.now() > deadline || cycles.length >= maxResults * 2) break;
    dfs(root, root, [root]);
  }

  return cycles
    .sort((a, b) => {
      if (a.isEligible !== b.isEligible) return a.isEligible ? -1 : 1;
      const tierRank = (t: ComputedMatchCycle['locationMatchType']) =>
        t === 'exact' ? 3 : t === 'zone' ? 2 : 1;
      if (tierRank(b.locationMatchType) !== tierRank(a.locationMatchType)) {
        return tierRank(b.locationMatchType) - tierRank(a.locationMatchType);
      }
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return a.cycle.length - b.cycle.length;
    })
    .slice(0, maxResults);
}
