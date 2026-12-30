import assert from 'node:assert/strict';
import {
  computeSmartRouteChains,
  evaluateRouteStrictness,
  parseNaturalTransferQuery,
  scoreListing,
  type SmartChainNode,
} from '../src/backend/services/smartSearchService';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  FAIL  ${name}\n        ${err?.message || err}`);
  }
}

console.log('\n=== IRMutual Smart Search, Route Strictness & 3-Way/4-Way Chain Tests ===\n');

test('Q1: "muje kota jana hai" → direction=to, target=Kota', () => {
  const res = parseNaturalTransferQuery('muje kota jana hai');
  assert.equal(res.direction, 'to');
  assert.equal(res.targetLocation?.division, 'Kota');
  assert.match(res.summaryText, /Currently posted in Kota/i);
});

test('Q2: "Kota" (bare city) → direction=to, target=Kota (leaving Kota only)', () => {
  const res = parseNaturalTransferQuery('Kota');
  assert.equal(res.direction, 'to');
  assert.equal(res.targetLocation?.division, 'Kota');
});

test('Q3: "muje bhavnagar se kota jana hai" → route Bhavnagar → Kota', () => {
  const res = parseNaturalTransferQuery('muje bhavnagar se kota jana hai');
  assert.equal(res.direction, 'route');
  assert.equal(res.fromLocation?.division, 'Bhavnagar');
  assert.equal(res.toLocation?.division, 'Kota');
});

test('Q4: "kota jana hai bhavnagar se" → route Bhavnagar → Kota', () => {
  const res = parseNaturalTransferQuery('kota jana hai bhavnagar se');
  assert.equal(res.direction, 'route');
  assert.equal(res.fromLocation?.division, 'Bhavnagar');
  assert.equal(res.toLocation?.division, 'Kota');
});

test('Strictness: Kota→Bhavnagar=exact-swap, Kota→Rajkot=nearby-dest-match, Kota→WR=zone-match, Jabalpur→Mumbai=conflict', () => {
  const route = parseNaturalTransferQuery('muje bhavnagar se kota jana hai');
  assert.ok(route.fromLocation && route.toLocation);

  assert.equal(
    evaluateRouteStrictness(
      {
        zone: 'West Central Railway',
        division: 'Kota',
        wantedZones: ['Western Railway'],
        wantedDivisions: ['Bhavnagar'],
      },
      route.fromLocation,
      route.toLocation
    ),
    'exact-swap'
  );

  assert.equal(
    evaluateRouteStrictness(
      {
        zone: 'West Central Railway',
        division: 'Kota',
        wantedZones: ['Western Railway'],
        wantedDivisions: ['Rajkot'],
      },
      route.fromLocation,
      route.toLocation
    ),
    'nearby-dest-match'
  );

  assert.equal(
    evaluateRouteStrictness(
      {
        zone: 'West Central Railway',
        division: 'Kota',
        wantedZones: ['Western Railway'],
        wantedDivisions: [],
      },
      route.fromLocation,
      route.toLocation
    ),
    'zone-match'
  );

  assert.equal(
    evaluateRouteStrictness(
      {
        zone: 'West Central Railway',
        division: 'Jabalpur',
        wantedZones: ['Western Railway'],
        wantedDivisions: ['Mumbai Central'],
      },
      route.fromLocation,
      route.toLocation
    ),
    'conflict'
  );
});

test('Chains: finds valid 3-Way loop (Bhavnagar → Kota → Jaipur → Bhavnagar) with score >= 85', () => {
  const route = parseNaturalTransferQuery('bhavnagar to kota');
  assert.ok(route.fromLocation && route.toLocation);

  const legB: SmartChainNode = {
    id: 'b1',
    hrmsId: 'B001',
    name: 'Ravi Sharma',
    zone: 'West Central Railway',
    division: 'Kota',
    department: 'Mechanical',
    post: 'ALP',
    gradePay: '1900',
    category: 'UR',
    wantedZones: ['North Western Railway'],
    wantedDivisions: ['Jaipur'],
    isVerified: true,
    listingType: 'pool',
  };

  const legC: SmartChainNode = {
    id: 'c1',
    hrmsId: 'C001',
    name: 'Mahesh Verma',
    zone: 'North Western Railway',
    division: 'Jaipur',
    department: 'Mechanical',
    post: 'ALP',
    gradePay: '1900',
    category: 'UR',
    wantedZones: ['Western Railway'],
    wantedDivisions: ['Bhavnagar'],
    isVerified: true,
    listingType: 'pool',
  };

  const chains = computeSmartRouteChains({
    fromLocation: route.fromLocation,
    toLocation: route.toLocation,
    legBPool: [legB],
    legCPool: [legC],
  });

  const c3 = chains.find((c) => c.type === '3-way');
  assert.ok(c3, 'Expected a 3-way chain');
  assert.equal(c3.cycle.length, 3);
  assert.ok(c3.matchScore >= 85, `Expected score >= 85, got ${c3.matchScore}`);
  assert.match(c3.bridgeLabel, /Jaipur/i);
});

test('Chains: finds valid 4-Way loop (Bhavnagar → Kota → Jaipur → Vadodara → Bhavnagar)', () => {
  const route = parseNaturalTransferQuery('bhavnagar to kota');
  assert.ok(route.fromLocation && route.toLocation);

  const legB: SmartChainNode = {
    id: 'b2',
    hrmsId: 'B002',
    name: 'Amit Meena',
    zone: 'West Central Railway',
    division: 'Kota',
    department: 'Operating (Traffic)',
    post: 'Pointsman',
    gradePay: '1800',
    category: 'UR',
    wantedZones: ['North Western Railway'],
    wantedDivisions: ['Jaipur'],
    isVerified: false,
    listingType: 'pool',
  };

  const legM: SmartChainNode = {
    id: 'm2',
    hrmsId: 'M002',
    name: 'Suresh Yadav',
    zone: 'North Western Railway',
    division: 'Jaipur',
    department: 'Operating (Traffic)',
    post: 'Pointsman',
    gradePay: '1800',
    category: 'UR',
    wantedZones: ['Western Railway'],
    wantedDivisions: ['Vadodara'],
    isVerified: false,
    listingType: 'pool',
  };

  const legC: SmartChainNode = {
    id: 'c2',
    hrmsId: 'C002',
    name: 'Kiran Patel',
    zone: 'Western Railway',
    division: 'Vadodara',
    department: 'Operating (Traffic)',
    post: 'Pointsman',
    gradePay: '1800',
    category: 'UR',
    wantedZones: ['Western Railway'],
    wantedDivisions: ['Bhavnagar'],
    isVerified: false,
    listingType: 'pool',
  };

  const chains = computeSmartRouteChains({
    fromLocation: route.fromLocation,
    toLocation: route.toLocation,
    legBPool: [legB],
    legCPool: [legC],
    legMidPool: [legM],
  });

  const c4 = chains.find((c) => c.type === '4-way');
  assert.ok(c4, 'Expected a 4-way chain');
  assert.equal(c4.cycle.length, 4);
  assert.match(c4.bridgeLabel, /Jaipur\s*→\s*Vadodara/i);
});

test('Chains: rejects incompatible Grade Pay / cadre (ALP 1900 vs Station Master 4200)', () => {
  const route = parseNaturalTransferQuery('bhavnagar to kota');
  assert.ok(route.fromLocation && route.toLocation);

  const alp: SmartChainNode = {
    id: 'b3',
    hrmsId: 'B003',
    name: 'ALP User',
    zone: 'West Central Railway',
    division: 'Kota',
    department: 'Mechanical',
    post: 'ALP',
    gradePay: '1900',
    category: 'UR',
    wantedZones: ['North Western Railway'],
    wantedDivisions: ['Jaipur'],
    listingType: 'pool',
  };

  const sm: SmartChainNode = {
    id: 'c3',
    hrmsId: 'C003',
    name: 'SM User',
    zone: 'North Western Railway',
    division: 'Jaipur',
    department: 'Operating (Traffic)',
    post: 'Station Master',
    gradePay: '4200',
    category: 'UR',
    wantedZones: ['Western Railway'],
    wantedDivisions: ['Bhavnagar'],
    listingType: 'pool',
  };

  const chains = computeSmartRouteChains({
    fromLocation: route.fromLocation,
    toLocation: route.toLocation,
    legBPool: [alp],
    legCPool: [sm],
  });

  assert.equal(chains.length, 0);
});

test('Scoring: produces plain-language matchReason strings for target, exact-swap, and nearby-dest', () => {
  const targetQ = parseNaturalTransferQuery('muje kota jana hai');
  const targetScore = scoreListing(
    {
      zone: 'West Central Railway',
      division: 'Kota',
      station: 'KOTA',
      post: 'ALP',
      gradePay: '1900',
      category: 'UR',
      wantedZones: ['North Western Railway'],
      wantedDivisions: ['Jaipur'],
      isVerified: true,
      contactMobile: '9999999999',
      updatedAt: new Date().toISOString(),
    },
    targetQ,
    false
  );
  assert.match(targetScore.reason, /Currently in Kota/i);
  assert.match(targetScore.reason, /Leaving towards Jaipur/i);
  assert.ok(targetScore.score >= 85);

  const routeQ = parseNaturalTransferQuery('muje bhavnagar se kota jana hai');
  const exactScore = scoreListing(
    {
      zone: 'West Central Railway',
      division: 'Kota',
      station: 'KOTA',
      post: 'ALP',
      gradePay: '1900',
      category: 'UR',
      wantedZones: ['Western Railway'],
      wantedDivisions: ['Bhavnagar'],
      isVerified: true,
      contactMobile: '9999999999',
      updatedAt: new Date().toISOString(),
    },
    routeQ,
    false
  );
  assert.match(exactScore.reason, /Direct 1-to-1 Swap/i);
  assert.ok(exactScore.score >= 85);

  const nearScore = scoreListing(
    {
      zone: 'West Central Railway',
      division: 'Kota',
      station: 'KOTA',
      post: 'ALP',
      gradePay: '1900',
      category: 'UR',
      wantedZones: ['Western Railway'],
      wantedDivisions: ['Rajkot'],
      isVerified: false,
      contactMobile: '9999999999',
      updatedAt: new Date().toISOString(),
    },
    routeQ,
    false
  );
  assert.match(nearScore.reason, /near Bhavnagar/i);
  assert.ok(nearScore.score >= 72 && nearScore.score <= 84);
});

console.log(`\nSUMMARY: ${passed}/${passed + failed} smart search tests PASSED (${failed} failed)\n`);
if (failed > 0) process.exit(1);
