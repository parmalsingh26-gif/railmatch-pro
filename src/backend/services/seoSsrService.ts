import {
  SEO_CORRIDORS,
  SEO_DIVISIONS,
  SEO_FAQS,
  SEO_POSTS,
  SEO_ZONES,
  resolveSeoMetadataForPath,
  type ResolvedSeoMeta,
} from '../../data/seoData';
import { CommunityPost } from '../models/CommunityPost';
import { TransferRequest } from '../models/TransferRequest';
import { isDbConnected } from '../config/db';
import { escapeRegex, sanitizeEmployeeDisplayName } from '../../data/railwayMasterData';
import { cache } from './cacheService';

export interface SsrSeoPayload {
  status: number;
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  extraHeadHtml: string;
  rootHtml: string;
}

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface SampleListing {
  name: string;
  zone: string;
  division: string;
  post: string;
  gradePay: string;
  category: string;
  wanted: string;
}

async function fetchPublicSeoPreview(meta: ResolvedSeoMeta): Promise<{
  totalActive: number;
  routeCount: number;
  samples: SampleListing[];
}> {
  if (!isDbConnected() || meta.kind === 'legal' || meta.kind === 'app' || meta.kind === 'unknown') {
    return { totalActive: 0, routeCount: 0, samples: [] };
  }

  try {
    const filter: Record<string, any> = { isActive: true };
    if (meta.kind === 'zone' && meta.entityLabel) {
      filter.$or = [{ zone: meta.entityLabel }, { wantedZones: meta.entityLabel }];
    } else if (meta.kind === 'division' && meta.entityLabel) {
      const rx = new RegExp(escapeRegex(meta.entityLabel), 'i');
      filter.$or = [{ division: rx }, { wantedDivisions: rx }];
    } else if (meta.kind === 'post' && meta.gp) {
      filter.gradePay = meta.gp;
    } else if (meta.kind === 'route' && meta.from && meta.to) {
      const rxFrom = new RegExp(escapeRegex(meta.from), 'i');
      const rxTo = new RegExp(escapeRegex(meta.to), 'i');
      filter.$or = [
        { division: rxFrom, wantedDivisions: rxTo },
        { division: rxTo, wantedDivisions: rxFrom },
        { division: rxTo },
      ];
    }

    const [trCount, cpCount, routeCount, cpSamples] = await Promise.all([
      TransferRequest.countDocuments({ isActive: true }).maxTimeMS(1500),
      CommunityPost.countDocuments({ isActive: true }).maxTimeMS(1500),
      meta.kind === 'static'
        ? Promise.resolve(0)
        : CommunityPost.countDocuments(filter).maxTimeMS(1500),
      CommunityPost.find(filter)
        .select('senderName zone division post gradePay category wantedZones wantedDivisions')
        .sort({ postedAt: -1 })
        .limit(6)
        .maxTimeMS(1500)
        .lean(),
    ]);

    const samples: SampleListing[] = cpSamples.map((p: any) => ({
      name: sanitizeEmployeeDisplayName(p.senderName || 'Railway Employee'),
      zone: String(p.zone || 'Indian Railways'),
      division: String(p.division || 'Division'),
      post: String(p.post || 'Railway Staff'),
      gradePay: String(p.gradePay || '1900'),
      category: String(p.category || 'UR'),
      wanted:
        (Array.isArray(p.wantedDivisions) && p.wantedDivisions.length > 0
          ? p.wantedDivisions.slice(0, 2).join(', ')
          : Array.isArray(p.wantedZones) && p.wantedZones.length > 0
            ? p.wantedZones.slice(0, 2).join(', ')
            : 'Open Zone'),
    }));

    return {
      totalActive: trCount + cpCount,
      routeCount: meta.kind === 'static' ? trCount + cpCount : routeCount,
      samples,
    };
  } catch {
    return { totalActive: 0, routeCount: 0, samples: [] };
  }
}

function buildRouteParagraphs(meta: ResolvedSeoMeta, totalActive: number, routeCount: number): string[] {
  const activeLabel = totalActive > 0 ? totalActive.toLocaleString('en-IN') : '3,400+';

  if (meta.kind === 'zone' && meta.entityLabel) {
    return [
      `Browse active mutual transfer requests in ${meta.entityLabel} (${meta.zoneCode}) across all divisions, departments, and grade pays. Currently ${routeCount > 0 ? routeCount.toLocaleString('en-IN') : 'dozens of'} listings match ${meta.entityLabel} out of ${activeLabel} active requests nationwide.`,
      `IRMutual automatically detects direct 1-to-1 mutual swaps as well as closed 3-way and 4-way mutual transfer chains involving ${meta.zoneCode}, and lets employees download official Joint Annexure-A PDF proformas aligned with IREM Vol-I Para 226.`,
    ];
  }
  if (meta.kind === 'division' && meta.entityLabel) {
    return [
      `Find verified and active mutual transfer partners for ${meta.entityLabel} Division (${meta.zoneCode}). We currently track ${routeCount > 0 ? routeCount.toLocaleString('en-IN') : 'active'} requests linked to ${meta.entityLabel} Division across ALP, Trackman, Station Master, Technician, Pointsman, Train Manager, Clerks, and JE cadres.`,
      `If a direct 1-to-1 exchange is not immediately available, IRMutual discovers nearby bordering divisions and 3-way closed-loop chain routes so employees can complete their transfer under Railway Board circulars RBE 131/2017 and RBE 08/2019.`,
    ];
  }
  if (meta.kind === 'post' && meta.entityLabel) {
    return [
      `Search ${meta.entityLabel} mutual transfer partners (Grade Pay ₹${meta.gp}) across all 18 Indian Railways zones and 70+ divisions. Compare roster categories (UR, OBC, SC, ST, EWS), medical standards (IRMM Vol-I A1–C2), and reversion rules before submitting on HRMS.`,
      `IRMutual includes ${activeLabel} live listings, direct route matching, 3-way chain discovery, and 7 printable A4 PDF application proformas in English and Hindi.`,
    ];
  }
  if (meta.kind === 'route' && meta.from && meta.to) {
    return [
      `Looking for a mutual transfer between ${meta.from} and ${meta.to}? IRMutual compares both direct 1-to-1 swaps and 3-way closed chain routes across Indian Railways divisions to help you reach your target posting faster.`,
      `Post your transfer details in 10 seconds to unlock instant route matches, set automatic match alerts, use Live Voice Sahayak in Hindi or English, and print your Joint Annexure-A or 3-Way Chain PDF application.`,
    ];
  }
  if (meta.tab === 'privacy') {
    return [
      'IRMutual (irmutual.in) respects employee privacy in alignment with India DPDP Act 2023. Mobile numbers remain masked for logged-out visitors, passwords are stored using bcrypt hashing, and live chat supports DTLS-encrypted WebRTC peer-to-peer messaging.',
      'We never sell, rent, or share employee contact data with third-party agents. Users can pause, mark Transfer Completed, or request permanent deletion anytime via support@irmutual.in.',
    ];
  }
  if (meta.tab === 'terms') {
    return [
      'By using IRMutual (irmutual.in), you confirm that your transfer listing represents a genuine Indian Railways employee request with accurate posting, grade pay, and roster category information. Unauthorized brokers, fees, or misleading listings are strictly prohibited.',
      'Always independently verify service sheets, HRMS IDs, reservation roster eligibility, and medical fitness before filing joint mutual transfer consent on official Indian Railways HRMS.',
    ];
  }
  if (meta.tab === 'disclaimer') {
    return [
      'IRMutual (irmutual.in) is an independent employee matching platform and is not affiliated with, endorsed by, or operated by the Ministry of Railways, Indian Railways, Railway Board, IRCTC, or hrms.indianrail.gov.in.',
      'All official mutual transfer approvals, seniority rules, and NOC clearances are strictly governed by IREM Vol-I Para 226 and applicable Railway Board RBE circulars.',
    ];
  }
  if (meta.tab === 'about') {
    return [
      'IRMutual (irmutual.in) is a free, independent Indian Railways mutual transfer portal covering all 18 zones and 70+ divisions. We help Loco Pilots, ALP, Trackmen, Station Masters, Technicians, Guards, Clerks, and Engineers discover direct 2-way and 3-way chain transfer partners with zero middlemen.',
      'Key tools include smart natural-language and Hindi/English voice search (Live Sahayak), real-data Zone Demand Analytics, IREM Para 226 Eligibility Checker, Auto Match Alerts, Shareable PNG Posters, and 7 official A4 PDF proformas.',
    ];
  }
  if (meta.tab === 'contact') {
    return [
      'For outdated listing removals, wrong phone number reports, account assistance, or grievance redressal, email support@irmutual.in with your HRMS ID or listing details. Typical response time is 24–48 hours.',
      'You can also click the Report flag directly on any listing card to submit it for immediate administrator review. Never send passwords or OTPs by email.',
    ];
  }
  return [
    `IRMutual (irmutual.in) is India's independent mutual transfer portal for Indian Railways employees, connecting ${activeLabel} active transfer requests across all 18 zones and 70+ divisions including NWR, WR, WCR, NR, CR, ECR, ER, SR, SCR, NCR, NER, SER, SECR, ECoR, SWR, NFR, and SCoR.`,
    'Find direct 1-to-1 swaps and 3-way closed-loop mutual transfer chains for ALP, Trackman, Group D Helper, Station Master, Technician, Pointsman, Train Manager (Goods Guard), Ticket Clerk, TTE, JE, and SSE. Ask Live Voice Sahayak in Hindi or English, check IREM Vol-I Para 226 rules, analyze live zone demand, and print 7 official A4 PDF proformas free.',
  ];
}

function renderSemanticRootHtml(
  meta: ResolvedSeoMeta,
  baseUrl: string,
  preview: { totalActive: number; routeCount: number; samples: SampleListing[] }
): string {
  if (meta.kind === 'unknown') {
    return `<div style="max-width:760px;margin:64px auto;padding:24px;font-family:system-ui,sans-serif;color:#0A2E2E">
  <header><a href="/" style="font-weight:800;font-size:20px;color:#0A2E2E;text-decoration:none">IRMutual — irmutual.in</a></header>
  <main style="margin-top:32px">
    <h1>404 — Page Not Found</h1>
    <p>The page you requested does not exist on IRMutual. Browse active Indian Railways mutual transfer listings below.</p>
    <p><a href="/">Explore Mutual Transfers</a> · <a href="/directory">Browse Transfer Directory</a> · <a href="/forms-proforma">Download Annexure-A PDF Forms</a></p>
  </main>
</div>`;
  }

  const paragraphs = buildRouteParagraphs(meta, preview.totalActive, preview.routeCount);
  const breadcrumbHtml = meta.breadcrumbs
    .map((b, i) =>
      i === meta.breadcrumbs.length - 1
        ? `<span>${esc(b.name)}</span>`
        : `<a href="${esc(b.path)}">${esc(b.name)}</a>`
    )
    .join(' / ');

  const samplesHtml =
    preview.samples.length > 0
      ? `<section>
      <h2>Active Mutual Transfer Listings</h2>
      <ul>
        ${preview.samples
          .map(
            (s) =>
              `<li><strong>${esc(s.name)}</strong> — ${esc(s.division)} (${esc(s.zone)}) to ${esc(s.wanted)} · ${esc(s.post)} · GP ₹${esc(s.gradePay)} · ${esc(s.category)}</li>`
          )
          .join('\n        ')}
      </ul>
    </section>`
      : '';

  const faqHtml =
    meta.kind === 'legal'
      ? ''
      : `<section>
      <h2>Frequently Asked Questions About Indian Railways Mutual Transfer</h2>
      ${SEO_FAQS.map(
        (f) =>
          `<article><h3>${esc(f.question)}</h3><p>${esc(f.answer)}</p></article>`
      ).join('\n      ')}
    </section>`;

  return `<div style="max-width:1120px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#141C1B;background:#FBF8F3">
  <header>
    <a href="${esc(baseUrl)}/"><strong>IRMutual</strong> (irmutual.in) — Indian Railways Mutual Transfer Portal</a>
    <nav aria-label="Primary">
      <a href="/">Explore</a> |
      <a href="/directory">Transfer Directory</a> |
      <a href="/matches">2-Way &amp; 3-Way Matches</a> |
      <a href="/zone-analytics">Zone Analytics</a> |
      <a href="/forms-proforma">Forms &amp; Annexure-A PDF</a> |
      <a href="/irem-rules">IREM Para 226 Rules</a> |
      <a href="/eligibility-checker">Eligibility Checker</a>
    </nav>
  </header>
  <nav aria-label="Breadcrumb">${breadcrumbHtml}</nav>
  <main>
    <h1>${esc(meta.h1)}</h1>
    ${paragraphs.map((p) => `<p>${esc(p)}</p>`).join('\n    ')}
    ${samplesHtml}
    <section>
      <h2>Mutual Transfer Tools Across All 18 Zones</h2>
      <ul>
        <li><a href="/matches">2-Way, 3-Way &amp; 4-Way Mutual Transfer Chain Finder</a></li>
        <li><a href="/forms-proforma">7 Official A4 PDF Proformas (Joint Annexure-A, IREM Para 226 Undertaking, 3-Way Chain, Reversion Consent)</a></li>
        <li><a href="/zone-analytics">Live Zone Supply &amp; Demand Analytics (All 18 Indian Railways Zones)</a></li>
        <li><a href="/irem-rules">IREM Vol-I Para 226 &amp; RBE Circular Guide (131/2017, 22/2018, 08/2019)</a></li>
      </ul>
    </section>
    <section>
      <h2>Browse by Indian Railways Zone</h2>
      <p>${SEO_ZONES.map((z) => `<a href="/transfers/zone/${esc(z.slug)}">${esc(z.name)} (${esc(z.code)})</a>`).join(' · ')}</p>
      <h2>Popular Divisions</h2>
      <p>${SEO_DIVISIONS.slice(0, 36).map((d) => `<a href="/transfers/division/${esc(d.slug)}">${esc(d.name)} (${esc(d.zoneCode)})</a>`).join(' · ')}</p>
      <h2>Browse by Cadre / Designation</h2>
      <p>${SEO_POSTS.map((p) => `<a href="/transfers/post/${esc(p.slug)}">${esc(p.name)}</a>`).join(' · ')}</p>
      <h2>Popular Mutual Transfer Routes</h2>
      <p>${SEO_CORRIDORS.slice(0, 20).map((c) => `<a href="/transfers/route/${esc(c.slug)}">${esc(c.from)} to ${esc(c.to)}</a>`).join(' · ')}</p>
    </section>
    ${faqHtml}
  </main>
  <footer>
    <p>Independent Indian Railways Mutual Transfer Directory — not affiliated with Ministry of Railways / IRCTC / HRMS.</p>
    <nav aria-label="Footer">
      <a href="/about">About Us</a> ·
      <a href="/privacy-policy">Privacy Policy</a> ·
      <a href="/terms">Terms of Use</a> ·
      <a href="/disclaimer">Disclaimer</a> ·
      <a href="/contact">Contact &amp; Support</a> ·
      <a href="/sitemap.xml">Sitemap</a>
    </nav>
  </footer>
</div>`;
}

export async function buildSsrSeoPayload(pathname: string, baseUrl: string): Promise<SsrSeoPayload> {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const meta = resolveSeoMetadataForPath(pathname);
  const canonicalUrl = `${cleanBase}${meta.canonicalPath === '/' ? '/' : meta.canonicalPath}`;
  const status = meta.isKnown ? 200 : 404;
  const robots = meta.noindex
    ? 'noindex, nofollow'
    : 'index, follow, max-image-preview:large, max-snippet:-1';

  const cacheKey = `ssr:${cleanBase}:${meta.canonicalPath}:${status}`;
  const cached = cache.get<SsrSeoPayload>(cacheKey);
  if (cached) return cached;

  const preview = await fetchPublicSeoPreview(meta);

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: meta.breadcrumbs.map((b, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: b.name,
      item: `${cleanBase}${b.path === '/' ? '/' : b.path}`,
    })),
  };

  const pageLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: meta.title,
    url: canonicalUrl,
    description: meta.description,
    inLanguage: ['en-IN', 'hi-IN'],
    isPartOf: {
      '@type': 'WebSite',
      name: 'IRMutual',
      url: cleanBase,
    },
  };

  const extraHeadParts = [
    `<link rel="alternate" hreflang="en-IN" href="${esc(canonicalUrl)}" />`,
    `<link rel="alternate" hreflang="hi-IN" href="${esc(canonicalUrl)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${esc(canonicalUrl)}" />`,
    meta.isKnown
      ? `<script type="application/ld+json">${JSON.stringify(breadcrumbLd)}</script>`
      : '',
    meta.isKnown
      ? `<script type="application/ld+json">${JSON.stringify(pageLd)}</script>`
      : '',
  ].filter(Boolean);

  const payload: SsrSeoPayload = {
    status,
    title: meta.title,
    description: meta.description,
    canonicalUrl,
    robots,
    extraHeadHtml: extraHeadParts.join('\n    '),
    rootHtml: renderSemanticRootHtml(meta, cleanBase, preview),
  };

  // Cache known pages 5 min; unknown 404s briefly so random probes don't bloat cache
  if (meta.isKnown) {
    cache.set(cacheKey, payload, 300_000);
  }
  return payload;
}
