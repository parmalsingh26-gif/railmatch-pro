import React from 'react';
import {
  ShieldCheck,
  FileText,
  AlertTriangle,
  Mail,
  Info,
  ArrowLeft,
  Lock,
  CheckCircle2,
  Scale,
  Flag,
} from 'lucide-react';
import { BrandLogo } from './ui/BrandLogo';

export type LegalPageId = 'about' | 'privacy' | 'terms' | 'disclaimer' | 'contact';

export default function LegalPages({
  page,
  onNavigate,
}: {
  page: LegalPageId;
  onNavigate: (tab: string) => void;
}) {
  const updated = 'December 28, 2026';

  const navTabs: Array<{ id: LegalPageId; label: string; icon: any }> = [
    { id: 'about', label: 'About Us', icon: Info },
    { id: 'privacy', label: 'Privacy Policy', icon: Lock },
    { id: 'terms', label: 'Terms of Use', icon: FileText },
    { id: 'disclaimer', label: 'Disclaimer', icon: AlertTriangle },
    { id: 'contact', label: 'Contact & Support', icon: Mail },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('explore')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A2E2E] dark:text-teal-300 hover:underline cursor-pointer"
        >
          <ArrowLeft size={14} /> Back to Explore
        </button>

        <div className="flex flex-wrap gap-1.5">
          {navTabs.map((t) => {
            const Icon = t.icon;
            const active = page === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onNavigate(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0A2E2E] text-white dark:bg-teal-500 dark:text-[#061D1D]'
                    : 'glass-chip text-[#5C625F] dark:text-[#98A29E] hover:text-[#0A2E2E] dark:hover:text-white'
                }`}
              >
                <Icon size={12} /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <article className="bg-white dark:bg-[#101818] border border-[#0A2E2E]/12 dark:border-white/10 rounded-3xl p-6 sm:p-10 shadow-sm space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 dark:border-white/10 pb-5 flex-wrap">
          <BrandLogo size={42} showWordmark subtitle="irmutual.in • Independent Employee Portal" />
          <span className="text-[11px] font-mono font-semibold text-[#5C625F] dark:text-[#98A29E]">
            Last Updated: {updated}
          </span>
        </div>

        {page === 'about' && (
          <div className="space-y-5 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <h1 className="font-display text-3xl font-bold text-[#0A2E2E] dark:text-white">
              About IRMutual (irmutual.in)
            </h1>
            <p>
              <strong>IRMutual</strong> is a free, independent digital platform built to help
              Indian Railways employees across all <strong>18 zones and 70+ divisions</strong>{' '}
              discover compatible mutual transfer partners quickly, safely, and transparently.
            </p>
            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              {[
                {
                  title: '2-Way & 3-Way Chain Matching',
                  desc: 'When no direct 1-to-1 swap exists, our route engine discovers closed 3-way & 4-way transfer loops automatically.',
                },
                {
                  title: 'Live Voice Sahayak',
                  desc: 'Speak in Hindi or English to search real-time transfer listings, routes, and IREM rules without complex filters.',
                },
                {
                  title: '7 Official A4 PDF Proformas',
                  desc: 'Generate Joint Annexure-A, IREM Para 226 Undertaking, Reversion Consent, 3-Way Application & NOC letters instantly.',
                },
                {
                  title: '100% Free & Zero Middlemen',
                  desc: 'We never charge railway staff for searching, posting, matching, analytics, PDF downloads, or live messaging.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="rounded-2xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 dark:border-white/10 p-4"
                >
                  <div className="font-bold text-[#0A2E2E] dark:text-teal-300 flex items-center gap-1.5">
                    <CheckCircle2 size={15} /> {card.title}
                  </div>
                  <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-1">{card.desc}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
              Note: IRMutual is strictly a discovery and paperwork helper. Official mutual transfer
              applications must always be submitted and approved through Indian Railways HRMS and
              your respective Personnel Branch / DRM (P) office.
            </p>
          </div>
        )}

        {page === 'privacy' && (
          <div className="space-y-5 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <h1 className="font-display text-3xl font-bold text-[#0A2E2E] dark:text-white flex items-center gap-2.5">
              <ShieldCheck className="text-[#0D6B5E]" size={28} /> Privacy Policy
            </h1>
            <p>
              Your privacy matters to us. This Privacy Policy describes how{' '}
              <strong>IRMutual (irmutual.in)</strong> collects, uses, and protects employee
              information in alignment with India&apos;s{' '}
              <strong>Digital Personal Data Protection (DPDP) Act, 2023</strong>.
            </p>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                1. Information We Collect
              </h2>
              <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
                <li>Basic profile fields you submit: Name, HRMS ID, mobile number, current zone, division, station, department, designation, grade pay, reservation category, medical category, and preferred transfer locations.</li>
                <li>Optional messages and match alerts you create inside the portal.</li>
                <li>Basic technical logs (rate-limiting &amp; security audit records) to prevent abuse and brute-force logins.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                2. Contact Masking &amp; Encryption
              </h2>
              <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
                <li><strong>Guest Phone Masking:</strong> Mobile numbers are masked for logged-out visitors to protect employees from scraping and spam.</li>
                <li><strong>Passwords:</strong> Stored exclusively using strong one-way bcrypt hashing — never in plain text.</li>
                <li><strong>Live Chat:</strong> Accepted employee connections support DTLS-encrypted WebRTC peer-to-peer messaging with secure server fallback.</li>
                <li><strong>No Data Selling:</strong> We never sell, rent, or trade employee contact data with third-party marketers or agents.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                3. Your Control &amp; Removal Rights
              </h2>
              <p className="text-xs sm:text-sm">
                You may edit, pause, or mark your listing as <strong>Transfer Completed</strong>{' '}
                anytime inside <em>My Profile</em> to hide it immediately from public search. Public
                listings can also be flagged using the Report (⚑) button or removed by emailing{' '}
                <a href="mailto:support@irmutual.in" className="text-[#0D6B5E] font-bold underline">
                  support@irmutual.in
                </a>
                .
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                4. Cookies &amp; Local Storage
              </h2>
              <p className="text-xs sm:text-sm">
                We use minimal browser storage strictly for login session tokens, theme/language
                preferences (English/Hindi), and your personal HRMS application checklist.
              </p>
            </section>
          </div>
        )}

        {page === 'terms' && (
          <div className="space-y-5 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <h1 className="font-display text-3xl font-bold text-[#0A2E2E] dark:text-white flex items-center gap-2.5">
              <Scale className="text-[#0D6B5E]" size={28} /> Terms of Use
            </h1>
            <p>
              By accessing or using <strong>IRMutual (irmutual.in)</strong>, you agree to comply
              with these Terms of Use:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm">
              <li><strong>Genuine Railway Employees Only:</strong> Listings must represent real mutual transfer requests with accurate zone, division, post, grade pay, and roster category details.</li>
              <li><strong>Zero Solicitation / Agents:</strong> Charging fees, soliciting bribes, acting as an unauthorized broker, or impersonating a railway official is strictly prohibited and results in immediate account suspension.</li>
              <li><strong>Independent Verification Required:</strong> Always verify your mutual partner&apos;s service sheet, HRMS ID, reservation roster eligibility, and medical fitness directly before signing joint consent declarations.</li>
              <li><strong>Moderation &amp; Takedowns:</strong> IRMutual reserves the right to remove duplicate, outdated, inaccurate, or reported listings to maintain directory quality.</li>
              <li><strong>No Guarantee of Approval:</strong> Compatibility scores and 3-way chains are informational aids; actual transfer sanction rests solely with Indian Railways authorities.</li>
            </ul>
          </div>
        )}

        {page === 'disclaimer' && (
          <div className="space-y-5 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <h1 className="font-display text-3xl font-bold text-[#0A2E2E] dark:text-white flex items-center gap-2.5">
              <AlertTriangle className="text-[#C85A26]" size={28} /> Official Disclaimer
            </h1>
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 text-xs sm:text-sm text-amber-950 dark:text-amber-100 font-medium">
              <strong>IRMutual (irmutual.in)</strong> is an independent, unofficial community
              matching platform created solely to assist Indian Railways employees. We are{' '}
              <strong>NOT affiliated with, endorsed by, or operated by</strong> the Ministry of
              Railways, Indian Railways, Railway Board, IRCTC, or the official HRMS portal (
              <code>hrms.indianrail.gov.in</code>).
            </div>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm">
              <li>Final mutual transfer eligibility, seniority fixation, reversion consent, and reservation roster protection are strictly governed by official Railway Board circulars (IREM Vol-I Para 226, RBE 131/2017, RBE 22/2018, RBE 08/2019, etc.).</li>
              <li>Generated Annexure-A PDF proformas and cover letters are standardized drafting templates — verify exact division-specific formats with your Controlling Officer / Sr. DPO before submission.</li>
              <li>Never share your official HRMS password, OTP, or bank details with anyone you meet online.</li>
            </ul>
          </div>
        )}

        {page === 'contact' && (
          <div className="space-y-5 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <h1 className="font-display text-3xl font-bold text-[#0A2E2E] dark:text-white flex items-center gap-2.5">
              <Mail className="text-[#0D6B5E]" size={28} /> Contact, Support &amp; Grievance Desk
            </h1>
            <p>
              Need help updating your posting, recovering an account, or removing an outdated
              listing? Use the fastest option below:
            </p>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 p-5 space-y-2">
                <div className="font-bold text-[#0A2E2E] dark:text-teal-300 flex items-center gap-2">
                  <Mail size={16} /> Support &amp; Data Removal Email
                </div>
                <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
                  For permanent listing deletion, wrong-number takedowns, or grievance redressal
                  (include your HRMS ID or phone last 4 digits):
                </p>
                <a
                  href="mailto:support@irmutual.in"
                  className="inline-block font-mono text-sm font-bold text-[#0D6B5E] dark:text-teal-300 underline"
                >
                  support@irmutual.in
                </a>
              </div>
              <div className="rounded-2xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 p-5 space-y-2">
                <div className="font-bold text-[#0A2E2E] dark:text-teal-300 flex items-center gap-2">
                  <Flag size={16} /> Fast In-App Reporting
                </div>
                <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
                  Already transferred or spotted a wrong mobile number? Click the{' '}
                  <strong>Report (⚑)</strong> icon directly on any listing card to flag it for
                  instant admin review.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="text-xs font-bold text-[#C85A26] hover:underline cursor-pointer"
                >
                  Go to Search Directory →
                </button>
              </div>
            </div>
            <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
              Typical response window: within 24–48 hours. Never include passwords or OTPs in
              support emails.
            </p>
          </div>
        )}
      </article>
    </div>
  );
}
