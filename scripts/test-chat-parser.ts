import assert from 'node:assert/strict';
import { parseChatDump } from '../src/backend/services/chatParserService';
import { normalizeGeminiTransferItem } from '../src/backend/services/geminiChatFilterService';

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

console.log('\n=== IRMutual Multilingual Railway Chat Parser & AI Normalizer Tests ===\n');

const SAMPLE_1 = `NEW MUTUAL TRANSFER REQUEST
━━━━━━━━━━━━━━━━━━━━
👤 Candidate: Saurabh (@Saur_rabh)

📝 Transfer Details:
📋 NEW MUTUAL TRANSFER REQUEST
━━━━━━━━━━━━━━━━━━━━
Name - PL
CATEGORY - ST
Post - JAA (CEN05/2024)
BASIC PAY - 29,200 (Level 5/2800)
Division - Kolkata HQ (SER)
Wanted Location - Lucknow/Moradabad/Delhi/Agra (Near Rajasthan)

Contact: 7733062187`;

const SAMPLE_2 = `NEW MUTUAL TRANSFER REQUEST
━━━━━━━━━━━━━━━━━━━━
👤 Candidate: Yadav जी👍 (Yadav जी👍)

📝 Transfer Details:
🤝🏻🇲‌🇺‌🇹‌🇺‌🇦‌🇱\u00a0 
🇹‌🇷‌🇦‌🇳‌🇸‌🇫‌🇪‌🇷‌🤝🏻

👉NAME :- Santosh\u00a0 kumar 

Department:- राजभाषा

👉CATEGORY - OBC

👉GRADE PAY - 4200 Level-6

👉 POST - Jr.Translator

👉ZONE - Mumbai WR 

👉🏻Station -\u00a0 चर्चगेट HQ

👉🏻WANTED-\u00a0 Prayagraj, Gorakhpur, Agra, Lucknow, Varanasi

Mob - 9452686386`;

test('Sample 1 (Saurabh / JAA / Basic Pay 29,200 / Kolkata HQ (SER) / Wanted LKO/MB/DLI/AGC Near Rajasthan)', () => {
  const res = parseChatDump({ rawText: SAMPLE_1, format: 'raw', source: 'telegram' });
  assert.equal(res.posts.length, 1, `Expected 1 post, got ${res.posts.length}`);
  const p = res.posts[0];
  assert.equal(p.senderName, 'Saurabh', `senderName=${p.senderName}`);
  assert.equal(p.category, 'ST');
  assert.match(p.post, /JAA/i, `post=${p.post}`);
  assert.equal(p.department, 'Accounts', `department=${p.department}`);
  assert.equal(p.gradePay, '2800', `gradePay=${p.gradePay}`);
  assert.equal(p.zone, 'South Eastern Railway', `zone=${p.zone}`);
  assert.equal(p.division, 'Kolkata HQ', `division=${p.division}`);
  assert.equal(p.contactMobile, '7733062187');
  for (const div of ['Lucknow', 'Moradabad', 'Delhi', 'Agra']) {
    assert.ok(p.wantedDivisions.includes(div), `Missing wantedDivision ${div} in ${JSON.stringify(p.wantedDivisions)}`);
  }
  assert.ok(p.wantedZones.includes('North Western Railway'), `Missing Rajasthan->NWR in ${JSON.stringify(p.wantedZones)}`);
  assert.ok(!p.wantedDivisions.includes('Kolkata HQ'), 'Current division leaked into wantedDivisions');
});

test('Sample 2 (Santosh kumar / राजभाषा / Jr.Translator / Mumbai WR / चर्चगेट HQ / 5 Wanted cities)', () => {
  const res = parseChatDump({ rawText: SAMPLE_2, format: 'raw', source: 'telegram' });
  assert.equal(res.posts.length, 1, `Expected 1 post, got ${res.posts.length}`);
  const p = res.posts[0];
  assert.match(p.senderName, /Santosh/i, `senderName=${p.senderName}`);
  assert.equal(p.department, 'Rajbhasha (Official Language)', `department=${p.department}`);
  assert.equal(p.category, 'OBC');
  assert.equal(p.gradePay, '4200', `gradePay=${p.gradePay}`);
  assert.match(p.post, /Translator/i, `post=${p.post}`);
  assert.equal(p.zone, 'Western Railway', `zone=${p.zone}`);
  assert.equal(p.division, 'Mumbai Central', `division=${p.division}`);
  assert.match(p.station, /Churchgate/i, `station=${p.station}`);
  assert.equal(p.contactMobile, '9452686386');
  for (const div of ['Prayagraj', 'Gorakhpur', 'Agra', 'Lucknow', 'Varanasi']) {
    assert.ok(p.wantedDivisions.includes(div), `Missing wantedDivision ${div} in ${JSON.stringify(p.wantedDivisions)}`);
  }
  assert.ok(!p.wantedDivisions.includes('Mumbai Central'), 'Current division leaked into wantedDivisions');
});

test('Combined multi-post Telegram paste splits into exactly 2 accurate posts', () => {
  const combined = `${SAMPLE_1}\n\n${SAMPLE_2}`;
  const res = parseChatDump({ rawText: combined, format: 'raw', source: 'telegram' });
  assert.equal(res.posts.length, 2, `Expected 2 posts, got ${res.posts.length}`);
  assert.equal(res.posts[0].contactMobile, '7733062187');
  assert.equal(res.posts[1].contactMobile, '9452686386');
});

test('Custom Post + Custom Unit (Konkan Railway) + Station preserved without becoming Unspecified/None', () => {
  const custom = `NAME - Manoj Patel
Post - Chief Bridge Inspector
Department - Engineering (Civil)
Zone - Konkan Railway
Division - Ratnagiri
Station - Madgaon Jn
Category - UR
Grade Pay - 4600
Wanted - Pune, Mumbai
Mob - 9876543210`;
  const res = parseChatDump({ rawText: custom, format: 'raw', source: 'telegram' });
  assert.equal(res.posts.length, 1);
  const p = res.posts[0];
  assert.equal(p.post, 'Chief Bridge Inspector');
  assert.equal(p.zone, 'Konkan Railway');
  assert.equal(p.division, 'Ratnagiri');
  assert.equal(p.station, 'Madgaon Jn');
  assert.equal(p.gradePay, '4600');
  assert.ok(p.wantedDivisions.includes('Pune'));
  assert.ok(p.wantedDivisions.includes('Mumbai'));
});

test('Strict Above-vs-Below Wanted boundary prevents cross-contamination', () => {
  const msg = `Name: Deepak Verma
Post: Technician III
Current Zone: WCR
Division: Kota
Station: Sawai Madhopur
Grade Pay: 1900
Category: OBC
Wanted: Jaipur, Ajmer
Contact: 9812345678`;
  const res = parseChatDump({ rawText: msg, format: 'raw', source: 'whatsapp' });
  assert.equal(res.posts.length, 1);
  const p = res.posts[0];
  assert.equal(p.zone, 'West Central Railway');
  assert.equal(p.division, 'Kota');
  assert.equal(p.station, 'Sawai Madhopur');
  assert.ok(p.wantedDivisions.includes('Jaipur') && p.wantedDivisions.includes('Ajmer'));
  assert.ok(!p.wantedDivisions.includes('Kota'), 'Kota leaked into wantedDivisions');
});

test('normalizeGeminiTransferItem preserves custom post, explicit zone override, and Churchgate HQ', () => {
  const p = normalizeGeminiTransferItem(
    {
      senderName: 'Santosh Kumar',
      contactMobile: '9452686386',
      zone: 'Western Railway',
      division: 'Mumbai Central',
      station: 'Churchgate HQ',
      department: 'Rajbhasha (Official Language)',
      post: 'Junior Translator (Rajbhasha)',
      gradePay: '4200',
      category: 'OBC',
      wantedZones: ['North Central Railway', 'North Eastern Railway'],
      wantedDivisions: ['Prayagraj', 'Gorakhpur', 'Agra', 'Lucknow', 'Varanasi'],
      wantedStations: [],
    },
    { idx: 0, text: SAMPLE_2, postedAt: new Date().toISOString(), reason: 'low_confidence' },
    'telegram',
    'Test Group'
  );
  assert.ok(p);
  assert.equal(p.zone, 'Western Railway');
  assert.equal(p.division, 'Mumbai Central');
  assert.equal(p.station, 'Churchgate HQ');
  assert.equal(p.department, 'Rajbhasha (Official Language)');
  assert.equal(p.post, 'Junior Translator (Rajbhasha)');

  const pCustom = normalizeGeminiTransferItem(
    {
      senderName: 'Ravi',
      contactMobile: '9988776655',
      zone: 'Konkan Railway',
      division: 'Ratnagiri',
      station: 'Khed Depot',
      department: 'Engineering (Civil)',
      post: 'Chief Bridge Inspector',
      gradePay: '4600',
      category: 'UR',
      wantedZones: ['Central Railway'],
      wantedDivisions: ['Pune'],
      wantedStations: [],
    },
    { idx: 1, text: 'Konkan Railway Chief Bridge Inspector', postedAt: new Date().toISOString(), reason: 'unparsed' },
    'telegram',
    'Test Group'
  );
  assert.ok(pCustom);
  assert.equal(pCustom.zone, 'Konkan Railway');
  assert.equal(pCustom.post, 'Chief Bridge Inspector');
  assert.equal(pCustom.station, 'Khed Depot');
});

console.log(`\nSUMMARY: ${passed}/${passed + failed} chat parser tests PASSED (${failed} failed)\n`);
if (failed > 0) process.exit(1);
