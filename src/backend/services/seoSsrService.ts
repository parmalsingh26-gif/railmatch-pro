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
import { COMPANY_INFO, FOUNDING_TEAM } from '../../config/companyInfo';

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
      `${COMPANY_INFO.name} (${COMPANY_INFO.hostname}) respects employee privacy across Mutual Transfer matching, 7th CPC TA & Contingency Billing, and Official Letter OCR drafting in alignment with India DPDP Act 2023.`,
      `Data runs over encrypted HTTPS/TLS transit with guest phone masking, salted password hashing, and DTLS-encrypted WebRTC chat. Request access, correction, or permanent deletion anytime via ${COMPANY_INFO.supportEmail}.`,
    ];
  }
  if (meta.tab === 'pricing') {
    return [
      `${COMPANY_INFO.name} follows a transparent Freemium SaaS business model. All live features—mutual transfer search, 7th CPC TA & Contingency billing (G.A. 31 / WR), and official letter drafting—are currently 100% free (₹0) during Early Access with no payment gateway or paid checkout active today.`,
      `${COMPANY_INFO.businessModelStatement} Optional Pro Individual subscriptions and usage-based API / Office Workspace plans are planned for future commercial rollout with transparent pricing announced ahead of launch.`,
    ];
  }
  if (meta.tab === 'terms') {
    return [
      `These Terms of Service govern use of ${COMPANY_INFO.name} (${COMPANY_INFO.hostname}) SaaS modules on an as-is, as-available basis. Listings must represent genuine Indian Railways employees; unauthorized brokers, fees, scraping, or abuse are strictly prohibited.`,
      `Always verify service sheets, HRMS IDs, reservation roster eligibility, TA entitlements, and official correspondence formats with your Controlling Officer / Sr. DPO. Legal enquiries: ${COMPANY_INFO.supportEmail}.`,
    ];
  }
  if (meta.tab === 'disclaimer') {
    return [
      'IRMutual (irmutual.in) is an independent software platform and is not affiliated with, endorsed by, or operated by the Ministry of Railways, Indian Railways, Railway Board, IRCTC, or hrms.indianrail.gov.in.',
      'All official mutual transfer approvals, seniority rules, and NOC clearances are strictly governed by IREM Vol-I Para 226 and applicable Railway Board RBE circulars.',
    ];
  }
  if (meta.tab === 'about') {
    const founderNames = FOUNDING_TEAM.map((f) => `${f.name} (${f.role})`).join(', ');
    return [
      `${COMPANY_INFO.name} (${COMPANY_INFO.hostname}) is a cloud-based workforce SaaS platform headquartered in ${COMPANY_INFO.hqLocation}, founded in ${COMPANY_INFO.foundedYear}. Our software suite combines 2-way & 3-way mutual transfer matching across all 18 zones, deterministic 7th CPC TA & Contingency billing (G.A. 31 & WR), and bilingual official letter/memo drafting with OCR scan-to-reply.`,
      `Leadership Team: ${founderNames}. ${COMPANY_INFO.businessModelStatement} Official inquiries: ${COMPANY_INFO.supportEmail}.`,
    ];
  }
  if (meta.tab === 'contact') {
    return [
      `Contact ${COMPANY_INFO.name} (${COMPANY_INFO.hqLocation}) at ${COMPANY_INFO.supportEmail} for support, Early Access office workspaces, permanent listing/data removal, or grievance redressal. Support hours: ${COMPANY_INFO.supportHours} (${COMPANY_INFO.responseTime}).`,
      `Leadership verification: ${FOUNDING_TEAM.map((f) => `${f.name} — ${f.role}`).join(' | ')}. Never send passwords or OTPs by email.`,
    ];
  }
  return [
    `${COMPANY_INFO.name} (${COMPANY_INFO.hostname}) is a cloud workforce SaaS platform for Indian Railways personnel, connecting ${activeLabel} active mutual transfer requests across all 18 zones and 70+ divisions alongside deterministic 7th CPC TA & Contingency billing and bilingual official correspondence tools.`,
    'Find direct 1-to-1 swaps and 3-way closed-loop mutual transfer chains for ALP, Trackman, Group D Helper, Station Master, Technician, Pointsman, Train Manager (Goods Guard), Ticket Clerk, TTE, JE, and SSE. Ask Live Voice Sahayak in Hindi or English, check IREM Vol-I Para 226 rules, generate G.A. 31 / WR TA bills, draft Rajbhasha memos, and print 7 official A4 PDF proformas.',
  ];
}

const SSR_STYLES = `<style>
.irm-ssr{min-height:100vh;background:#FBF8F3;color:#141C1B;font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;margin:0;padding:0}
.irm-ssr *{box-sizing:border-box}
.irm-ssr a{color:#0A2E2E;text-decoration:none}
.irm-ssr-hdr{height:64px;background:rgba(251,248,243,.92);border-bottom:1px solid rgba(10,46,46,.08);display:flex;align-items:center;justify-content:space-between;padding:0 24px;position:sticky;top:0}
.irm-ssr-brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:15px;color:#0A2E2E}
.irm-ssr-mark{width:34px;height:34px;border-radius:10px;background:#0A2E2E;display:inline-flex;align-items:center;justify-content:center;color:#5FE3BE;font-weight:900;font-size:16px}
.irm-ssr-sub{display:block;font-size:10px;font-weight:600;color:#5C625F}
.irm-ssr-nav{display:flex;gap:16px;font-size:12.5px;font-weight:600}
.irm-ssr-nav a{color:#5C625F}
.irm-ssr-nav a:hover{color:#0A2E2E}
.irm-ssr-hero{min-height:calc(100vh - 64px);max-width:860px;margin:0 auto;padding:72px 20px 56px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.irm-ssr-pill{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:#E4F2ED;color:#0A2E2E;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;margin-bottom:20px}
.irm-ssr-dot{width:7px;height:7px;border-radius:50%;background:#0D6B5E}
.irm-ssr-h1{font-family:'Fraunces',Georgia,serif;font-size:clamp(1.85rem,4vw,2.9rem);line-height:1.14;font-weight:600;color:#0A2E2E;margin:0 0 14px;letter-spacing:-.02em}
.irm-ssr-lead{font-size:15px;line-height:1.6;color:#5C625F;max-width:680px;margin:0 0 28px}
.irm-ssr-searchbox{width:100%;max-width:640px;height:58px;border-radius:18px;background:#fff;border:1px solid rgba(10,46,46,.12);box-shadow:0 12px 30px -12px rgba(10,46,46,.14);display:flex;align-items:center;justify-content:space-between;padding:0 10px 0 20px;color:#8A928E;font-size:13.5px}
.irm-ssr-btn{padding:10px 18px;border-radius:12px;background:#0A2E2E;color:#FBF8F3;font-size:12px;font-weight:700}
.irm-ssr-loader{margin-top:22px;display:flex;align-items:center;gap:8px;font-size:12px;color:#0D6B5E;font-weight:600}
.irm-ssr-bar{width:120px;height:4px;border-radius:999px;background:#E4F2ED;overflow:hidden;position:relative}
.irm-ssr-bar i{position:absolute;inset:0;width:45%;border-radius:999px;background:#0D6B5E;animation:irmPulse 1.1s ease-in-out infinite}
@keyframes irmPulse{0%{transform:translateX(-100%)}100%{transform:translateX(240%)}}
.irm-ssr-body{max-width:1120px;margin:0 auto;padding:24px 20px 48px;display:flex;flex-direction:column;gap:24px}
.irm-ssr-bc{font-size:12px;color:#5C625F}
.irm-ssr-bc a{color:#0D6B5E;font-weight:600}
.irm-ssr-card{background:#fff;border:1px solid rgba(10,46,46,.09);border-radius:20px;padding:22px}
.irm-ssr-card h2{font-size:17px;font-weight:800;color:#0A2E2E;margin:0 0 12px}
.irm-ssr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;list-style:none;margin:0;padding:0}
.irm-ssr-item{background:#FBF8F3;border:1px solid rgba(10,46,46,.08);border-radius:14px;padding:12px 14px;font-size:12.5px;line-height:1.5}
.irm-ssr-tags{display:flex;flex-wrap:wrap;gap:8px;margin:0}
.irm-ssr-tag{padding:6px 12px;border-radius:999px;background:#FBF8F3;border:1px solid rgba(10,46,46,.1);font-size:12px;font-weight:600;color:#0A2E2E}
.irm-ssr-faq{border-top:1px solid rgba(10,46,46,.08);padding:12px 0}
.irm-ssr-faq h3{font-size:13.5px;font-weight:700;color:#0A2E2E;margin:0 0 4px}
.irm-ssr-faq p{font-size:12.5px;color:#5C625F;margin:0;line-height:1.55}
.irm-ssr-ftr{border-top:1px solid rgba(10,46,46,.08);background:#fff;padding:24px 20px;text-align:center;font-size:12px;color:#5C625F}
.irm-ssr-ftr nav{margin-top:8px;display:flex;flex-wrap:wrap;justify-content:center;gap:14px}
.irm-ssr-ftr a{color:#0D6B5E;font-weight:600}
@media(max-width:720px){.irm-ssr-nav{display:none}.irm-ssr-hero{padding:44px 16px}}
</style>`;

function renderSemanticRootHtml(
  meta: ResolvedSeoMeta,
  baseUrl: string,
  preview: { totalActive: number; routeCount: number; samples: SampleListing[] }
): string {
  if (meta.kind === 'unknown') {
    return `${SSR_STYLES}<div class="irm-ssr">
  <header class="irm-ssr-hdr">
    <a href="/" class="irm-ssr-brand"><span class="irm-ssr-mark">⇄</span><span>IRMutual<span class="irm-ssr-sub">irmutual.in</span></span></a>
  </header>
  <main class="irm-ssr-hero">
    <span class="irm-ssr-pill"><span class="irm-ssr-dot"></span>Error 404</span>
    <h1 class="irm-ssr-h1">404 — Page Not Found</h1>
    <p class="irm-ssr-lead">The page you requested does not exist on IRMutual. Return home to search active Indian Railways mutual transfer listings across all 18 zones.</p>
    <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center">
      <a href="/" class="irm-ssr-btn">Explore Mutual Transfers</a>
      <a href="/directory" class="irm-ssr-tag">Browse Directory</a>
      <a href="/forms-proforma" class="irm-ssr-tag">Annexure-A PDF Forms</a>
    </div>
  </main>
</div>`;
  }

  const paragraphs = buildRouteParagraphs(meta, preview.totalActive, preview.routeCount);
  const leadParagraph = paragraphs[0] || '';
  const extraParagraphs = paragraphs.slice(1);
  const breadcrumbHtml = meta.breadcrumbs
    .map((b, i) =>
      i === meta.breadcrumbs.length - 1
        ? `<span>${esc(b.name)}</span>`
        : `<a href="${esc(b.path)}">${esc(b.name)}</a>`
    )
    .join(' / ');

  const samplesHtml =
    preview.samples.length > 0
      ? `<section class="irm-ssr-card">
      <h2>Active Mutual Transfer Listings</h2>
      <ul class="irm-ssr-grid">
        ${preview.samples
          .map(
            (s) =>
              `<li class="irm-ssr-item"><strong>${esc(s.name)}</strong><br/>${esc(s.division)} (${esc(s.zone)}) → ${esc(s.wanted)}<br/><span style="color:#5C625F">${esc(s.post)} • GP ₹${esc(s.gradePay)} • ${esc(s.category)}</span></li>`
          )
          .join('\n        ')}
      </ul>
    </section>`
      : '';

  const faqHtml =
    meta.kind === 'legal'
      ? ''
      : `<section class="irm-ssr-card">
      <h2>Frequently Asked Questions About Indian Railways Mutual Transfer</h2>
      ${SEO_FAQS.map(
        (f) =>
          `<article class="irm-ssr-faq"><h3>${esc(f.question)}</h3><p>${esc(f.answer)}</p></article>`
      ).join('\n      ')}
    </section>`;

  return `${SSR_STYLES}<div class="irm-ssr">
  <header class="irm-ssr-hdr">
    <a href="${esc(baseUrl)}/" class="irm-ssr-brand"><span class="irm-ssr-mark">⇄</span><span>IRMutual<span class="irm-ssr-sub">irmutual.in</span></span></a>
    <nav class="irm-ssr-nav" aria-label="Primary">
      <a href="/">Explore</a>
      <a href="/directory">Directory</a>
      <a href="/matches">Matches</a>
      <a href="/ta-calculator">TA Bill</a>
      <a href="/office-letters">Office Letters</a>
      <a href="/pricing">Pricing</a>
      <a href="/about">About</a>
    </nav>
  </header>
  <main>
    <section class="irm-ssr-hero">
      <div class="irm-ssr-pill"><span class="irm-ssr-dot"></span>All 18 Zones • 70+ Divisions • Free Portal</div>
      <h1 class="irm-ssr-h1">${esc(meta.h1)}</h1>
      <p class="irm-ssr-lead">${esc(leadParagraph)}</p>
      <div class="irm-ssr-searchbox" aria-hidden="true">
        <span>Search zone, division, post or route…</span>
        <span class="irm-ssr-btn">Search</span>
      </div>
      <div class="irm-ssr-loader"><span class="irm-ssr-bar"><i></i></span><span>Loading live portal…</span></div>
    </section>
    <div class="irm-ssr-body">
      <nav class="irm-ssr-bc" aria-label="Breadcrumb">${breadcrumbHtml}</nav>
      ${extraParagraphs.length > 0 ? `<section class="irm-ssr-card">${extraParagraphs.map((p) => `<p style="font-size:13.5px;line-height:1.65;color:#33413F;margin:0">${esc(p)}</p>`).join('')}</section>` : ''}
      ${samplesHtml}
      <section class="irm-ssr-card">
        <h2>Mutual Transfer Tools Across All 18 Zones</h2>
        <ul class="irm-ssr-grid">
          <li class="irm-ssr-item"><a href="/matches"><strong>2-Way, 3-Way &amp; 4-Way Chain Finder</strong></a></li>
          <li class="irm-ssr-item"><a href="/forms-proforma"><strong>12 Official DRM Forms &amp; 6-in-1 PDF Pack</strong></a></li>
          <li class="irm-ssr-item"><a href="/calculator"><strong>Seniority &amp; 7th CPC Pay Calculator</strong></a></li>
          <li class="irm-ssr-item"><a href="/zone-analytics"><strong>Live Zone Supply &amp; Demand Analytics</strong></a></li>
        </ul>
      </section>
      <section class="irm-ssr-card">
        <h2>Browse by Indian Railways Zone</h2>
        <p class="irm-ssr-tags">${SEO_ZONES.map((z) => `<a class="irm-ssr-tag" href="/transfers/zone/${esc(z.slug)}">${esc(z.name)} (${esc(z.code)})</a>`).join('')}</p>
        <h2 style="margin-top:20px">Popular Divisions</h2>
        <p class="irm-ssr-tags">${SEO_DIVISIONS.slice(0, 36).map((d) => `<a class="irm-ssr-tag" href="/transfers/division/${esc(d.slug)}">${esc(d.name)} (${esc(d.zoneCode)})</a>`).join('')}</p>
        <h2 style="margin-top:20px">Browse by Cadre / Designation</h2>
        <p class="irm-ssr-tags">${SEO_POSTS.map((p) => `<a class="irm-ssr-tag" href="/transfers/post/${esc(p.slug)}">${esc(p.name)}</a>`).join('')}</p>
        <h2 style="margin-top:20px">Popular Mutual Transfer Routes</h2>
        <p class="irm-ssr-tags">${SEO_CORRIDORS.slice(0, 20).map((c) => `<a class="irm-ssr-tag" href="/transfers/route/${esc(c.slug)}">${esc(c.from)} → ${esc(c.to)}</a>`).join('')}</p>
      </section>
      ${faqHtml}
    </div>
  </main>
  <footer class="irm-ssr-ftr">
    <p>© ${new Date().getFullYear()} ${esc(COMPANY_INFO.name)} (${esc(COMPANY_INFO.hostname)}) · ${esc(COMPANY_INFO.hqLocation)} — Independent SaaS platform, not affiliated with Ministry of Railways / IRCTC / HRMS. Contact: <a href="mailto:${esc(COMPANY_INFO.supportEmail)}">${esc(COMPANY_INFO.supportEmail)}</a></p>
    <nav aria-label="Footer">
      <a href="/about">About &amp; Team</a>
      <a href="/pricing">Pricing</a>
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
      <a href="/disclaimer">Disclaimer</a>
      <a href="/contact">Contact</a>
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

  const founderLdList = FOUNDING_TEAM.map((f) => {
    const person: Record<string, any> = {
      '@type': 'Person',
      name: f.name,
      jobTitle: f.role,
      email: f.email,
      image: `${cleanBase}${f.photo}`,
      address: {
        '@type': 'PostalAddress',
        addressLocality: COMPANY_INFO.hqCity,
        addressRegion: COMPANY_INFO.hqRegion,
        addressCountry: COMPANY_INFO.hqCountry,
      },
    };
    if (f.linkedinUrl) {
      person.sameAs = [f.linkedinUrl];
    }
    return person;
  });

  const pageLd =
    meta.tab === 'about'
      ? {
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          name: meta.title,
          url: canonicalUrl,
          description: meta.description,
          inLanguage: ['en-IN', 'hi-IN'],
          isPartOf: {
            '@type': 'WebSite',
            name: COMPANY_INFO.name,
            url: cleanBase,
          },
          mainEntity: {
            '@type': 'Organization',
            name: COMPANY_INFO.name,
            url: cleanBase,
            logo: `${cleanBase}/logo.png`,
            foundingDate: String(COMPANY_INFO.foundedYear),
            email: COMPANY_INFO.supportEmail,
            address: {
              '@type': 'PostalAddress',
              addressLocality: COMPANY_INFO.hqCity,
              addressRegion: COMPANY_INFO.hqRegion,
              addressCountry: COMPANY_INFO.hqCountry,
            },
            contactPoint: {
              '@type': 'ContactPoint',
              contactType: 'customer support',
              email: COMPANY_INFO.supportEmail,
              availableLanguage: ['English', 'Hindi'],
            },
            founder: founderLdList,
          },
        }
      : meta.tab === 'pricing'
        ? {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: meta.title,
            url: canonicalUrl,
            description: meta.description,
            inLanguage: ['en-IN', 'hi-IN'],
            isPartOf: {
              '@type': 'WebSite',
              name: COMPANY_INFO.name,
              url: cleanBase,
            },
            mainEntity: {
              '@type': ['SoftwareApplication', 'WebApplication'],
              name: COMPANY_INFO.name,
              url: cleanBase,
              applicationCategory: 'BusinessApplication',
              operatingSystem: 'Web',
              offers: [
                {
                  '@type': 'Offer',
                  name: 'Free / Early Access',
                  price: '0',
                  priceCurrency: 'INR',
                  availability: 'https://schema.org/InStock',
                  description:
                    'All live modules are free during Early Access with no payment required today; paid Pro and API/Office Workspace plans are planned for future release.',
                },
              ],
            },
          }
        : {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: meta.title,
            url: canonicalUrl,
            description: meta.description,
            inLanguage: ['en-IN', 'hi-IN'],
            isPartOf: {
              '@type': 'WebSite',
              name: COMPANY_INFO.name,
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
