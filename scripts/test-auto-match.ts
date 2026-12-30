import assert from 'node:assert/strict';
import {
  evaluateAutoMatchPair,
  type AutoMatchUserReq,
} from '../src/backend/services/alertService';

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

console.log('\n=== IRMutual Auto-Match Radar Unit Tests ===\n');

const bhavnagarToKotaAlp: AutoMatchUserReq = {
  userId: 'user-bhavnagar-1',
  zone: 'Western Railway',
  division: 'Bhavnagar',
  department: 'Mechanical',
  post: 'ALP',
  gradePay: '1900',
  category: 'UR',
  wantedZones: ['West Central Railway'],
  wantedDivisions: ['Kota'],
};

test('Exact direct reverse swap (Kota → Bhavnagar, ALP 1900) → direct, score >= 90', () => {
  const res = evaluateAutoMatchPair(bhavnagarToKotaAlp, {
    userId: 'user-kota-2',
    senderName: 'Ramesh Meena',
    zone: 'West Central Railway',
    division: 'Kota',
    department: 'Mechanical',
    post: 'ALP',
    gradePay: '1900',
    category: 'UR',
    wantedZones: ['Western Railway'],
    wantedDivisions: ['Bhavnagar'],
  });
  assert.ok(res, 'Expected direct match');
  assert.equal(res.matchKind, 'direct');
  assert.ok(res.matchScore >= 90, `Expected score >= 90, got ${res.matchScore}`);
  assert.match(res.reason, /Direct 1-to-1 Swap/i);
});

test('Nearby return swap (Kota → Rajkot near Bhavnagar, ALP 1900) → nearby, score >= 75', () => {
  const res = evaluateAutoMatchPair(bhavnagarToKotaAlp, {
    userId: 'user-kota-3',
    senderName: 'Vikram Singh',
    zone: 'West Central Railway',
    division: 'Kota',
    department: 'Mechanical',
    post: 'ALP',
    gradePay: '1900',
    category: 'UR',
    wantedZones: ['Western Railway'],
    wantedDivisions: ['Rajkot'],
  });
  assert.ok(res, 'Expected nearby return match');
  assert.equal(res.matchKind, 'nearby');
  assert.ok(res.matchScore >= 75, `Expected score >= 75, got ${res.matchScore}`);
});

test('Open-zone reverse swap (Kota → Western Railway, open divisions) → allowed', () => {
  const res = evaluateAutoMatchPair(bhavnagarToKotaAlp, {
    userId: 'user-kota-4',
    senderName: 'Suresh Kumar',
    zone: 'West Central Railway',
    division: 'Kota',
    department: 'Mechanical',
    post: 'ALP',
    gradePay: '1900',
    category: 'UR',
    wantedZones: ['Western Railway'],
    wantedDivisions: [],
  });
  assert.ok(res, 'Expected zone-open match');
  assert.equal(res.matchKind, 'nearby');
});

test('Rejects incompatible cadre & Grade Pay (Station Master 4200 vs ALP 1900)', () => {
  const res = evaluateAutoMatchPair(bhavnagarToKotaAlp, {
    userId: 'user-kota-sm',
    senderName: 'SM Partner',
    zone: 'West Central Railway',
    division: 'Kota',
    department: 'Operating (Traffic)',
    post: 'Station Master',
    gradePay: '4200',
    category: 'UR',
    wantedZones: ['Western Railway'],
    wantedDivisions: ['Bhavnagar'],
  });
  assert.equal(res, null);
});

test('Rejects same-direction competitor (Mumbai → Kota when User wants Kota)', () => {
  const res = evaluateAutoMatchPair(bhavnagarToKotaAlp, {
    userId: 'user-mumbai-comp',
    senderName: 'Competitor',
    zone: 'Central Railway',
    division: 'Mumbai',
    department: 'Mechanical',
    post: 'ALP',
    gradePay: '1900',
    category: 'UR',
    wantedZones: ['West Central Railway'],
    wantedDivisions: ['Kota'],
  });
  assert.equal(res, null);
});

test('Rejects unrelated same-zone pair (Jabalpur → Mumbai Central for Bhavnagar → Kota)', () => {
  const res = evaluateAutoMatchPair(bhavnagarToKotaAlp, {
    userId: 'user-jbp-unrelated',
    senderName: 'Unrelated Staff',
    zone: 'West Central Railway',
    division: 'Jabalpur',
    department: 'Mechanical',
    post: 'ALP',
    gradePay: '1900',
    category: 'UR',
    wantedZones: ['Western Railway'],
    wantedDivisions: ['Mumbai Central'],
  });
  assert.equal(res, null);
});

test('Rejects self-match (same userId)', () => {
  const res = evaluateAutoMatchPair(bhavnagarToKotaAlp, {
    userId: 'user-bhavnagar-1',
    senderName: 'Myself',
    zone: 'West Central Railway',
    division: 'Kota',
    department: 'Mechanical',
    post: 'ALP',
    gradePay: '1900',
    category: 'UR',
    wantedZones: ['Western Railway'],
    wantedDivisions: ['Bhavnagar'],
  });
  assert.equal(res, null);
});

console.log(`\nSUMMARY: ${passed}/${passed + failed} auto-match tests PASSED (${failed} failed)\n`);
if (failed > 0) process.exit(1);
