import { RailwayRuleEngine, type MasterProfile } from '../../railwayRuleEngine';
import { normalizeDepartment, type MedicalCategory, type RecruitmentType, type SocialCategory } from '../../data/railwayMasterData';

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
  wantedZones: string[];
  wantedDivisions: string[];
  wantedStations: string[];
}

export interface ComputedMatchCycle {
  id: string;
  type: '2-way' | '3-way' | '4-way';
  matchScore: number;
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

function wantsLocation(seeker: CandidateEmployee, target: CandidateEmployee): boolean {
  if (!seeker.wantedZones.includes(target.zone)) return false;
  if (seeker.wantedDivisions?.length > 0) {
    const targetDiv = target.division.toLowerCase();
    const divMatch = seeker.wantedDivisions.some((d) => targetDiv.includes(d.toLowerCase()) || d.toLowerCase().includes(targetDiv));
    if (!divMatch) return false;
  }
  return true;
}

export interface FindMatchesOptions {
  maxDepth?: number;
  maxResults?: number;
  rootUserId?: string;
  onlyEligible?: boolean;
  minScore?: number;
  timeBudgetMs?: number;
}

/**
 * Bucketed, rule-validated cycle matchmaking algorithm.
 * Avoids O(N^2) scanning by indexing candidates by (normalizedDepartment|gradePay|zone).
 * Enforces strict time & result budgets so the event loop is never blocked.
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
    minScore = 0,
    timeBudgetMs = 250,
  } = options;

  const deadline = Date.now() + timeBudgetMs;
  const clampedDepth = Math.max(2, Math.min(4, maxDepth));

  // Build bucket index: dept|gradePay|zone -> CandidateEmployee[]
  const bucketMap = new Map<string, CandidateEmployee[]>();
  const profileCache = new Map<string, MasterProfile>();
  const evalCache = new Map<string, ReturnType<typeof RailwayRuleEngine.evaluateMatch>>();

  const getBucketKey = (dept: string, gp: string, zone: string) =>
    `${normalizeDepartment(dept)}|${String(gp).trim()}|${String(zone).trim()}`;

  for (const emp of employees) {
    const key = getBucketKey(emp.department, emp.gradePay, emp.zone);
    let bucket = bucketMap.get(key);
    if (!bucket) {
      bucket = [];
      bucketMap.set(key, bucket);
    }
    bucket.push(emp);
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

  // Lazy neighbor lookup using zone buckets
  const neighborCache = new Map<string, CandidateEmployee[]>();
  const getNeighbors = (emp: CandidateEmployee): CandidateEmployee[] => {
    let cached = neighborCache.get(emp.id);
    if (cached) return cached;

    const results: CandidateEmployee[] = [];
    const seen = new Set<string>();
    for (const wantedZone of emp.wantedZones) {
      const bucket = bucketMap.get(getBucketKey(emp.department, emp.gradePay, wantedZone));
      if (!bucket) continue;
      for (const candidate of bucket) {
        if (candidate.id === emp.id || seen.has(candidate.id)) continue;
        if (!wantsLocation(emp, candidate)) continue;
        const evaluation = getEdgeEval(emp, candidate);
        if (onlyEligible && !evaluation.isEligible) continue;
        seen.add(candidate.id);
        results.push(candidate);
        if (results.length >= 25) break; // Bound branching factor
      }
      if (results.length >= 25) break;
    }
    neighborCache.set(emp.id, results);
    return results;
  };

  const cycles: ComputedMatchCycle[] = [];
  const seenCycles = new Set<string>();

  const roots = rootUserId
    ? employees.filter((e) => e.userId === rootUserId)
    : employees.slice(0, 60);

  const dfs = (current: CandidateEmployee, start: CandidateEmployee, path: CandidateEmployee[]) => {
    if (cycles.length >= maxResults * 2 || Date.now() > deadline) return;
    if (path.length > clampedDepth) return;

    const neighbors = getNeighbors(current);
    for (const neighbor of neighbors) {
      if (cycles.length >= maxResults * 2 || Date.now() > deadline) return;

      if (neighbor.id === start.id && path.length >= 2) {
        const canonicalKey = path.map((p) => p.id).sort().join('|');
        if (seenCycles.has(canonicalKey)) continue;
        seenCycles.add(canonicalKey);

        const edgeEvaluations = path.map((node, idx) => {
          const next = path[(idx + 1) % path.length];
          const ev = getEdgeEval(node, next);
          return {
            fromHrmsId: node.hrmsId,
            toHrmsId: next.hrmsId,
            score: ev.compatibilityScore,
            isEligible: ev.isEligible,
            requiresReversion: ev.requiresReversion,
          };
        });

        const allEligible = edgeEvaluations.every((e) => e.isEligible);
        const anyReversion = edgeEvaluations.some((e) => e.requiresReversion);
        const avgEdgeScore = Math.round(
          edgeEvaluations.reduce((sum, e) => sum + e.score, 0) / edgeEvaluations.length
        );
        // Subtle deterministic bonus for direct 2-way matches and verified partners
        const typeBonus = path.length === 2 ? 0 : path.length === 3 ? -3 : -6;
        const verifiedRatio = path.filter((p) => p.isVerified).length / path.length;
        const finalScore = Math.max(0, Math.min(100, Math.round(avgEdgeScore + typeBonus + verifiedRatio * 2)));

        if (onlyEligible && !allEligible) continue;
        if (finalScore < minScore) continue;

        const cycleType: '2-way' | '3-way' | '4-way' =
          path.length === 2 ? '2-way' : path.length === 3 ? '3-way' : '4-way';

        cycles.push({
          id: canonicalKey,
          type: cycleType,
          matchScore: finalScore,
          isEligible: allEligible,
          requiresReversion: anyReversion,
          summary: allEligible
            ? anyReversion
              ? 'Eligible subject to reversion consent.'
              : 'All IREM core checks passed.'
            : 'Has one or more rule restrictions — view breakdown before connecting.',
          cycle: [...path],
          edgeEvaluations,
        });
      } else if (path.length < clampedDepth && !path.some((p) => p.id === neighbor.id)) {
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
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return a.cycle.length - b.cycle.length;
    })
    .slice(0, maxResults);
}
