import React, { useState } from 'react';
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
  MapPin,
  Clock,
  Building2,
  Layers,
  ExternalLink,
  ArrowRight,
  HelpCircle,
  Sparkles,
  FileSpreadsheet,
  FilePenLine,
  Users,
  Calendar,
} from 'lucide-react';
import { BrandLogo } from './ui/BrandLogo';
import {
  COMPANY_INFO,
  FOUNDING_TEAM,
  PRICING_TIERS,
  type FounderProfile,
} from '../config/companyInfo';

export type LegalPageId =
  | 'about'
  | 'pricing'
  | 'privacy'
  | 'terms'
  | 'disclaimer'
  | 'contact';

function FounderAvatar({ founder }: { founder: FounderProfile }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed || !founder.photo) {
    return (
      <div className="aspect-[4/3] w-full bg-gradient-to-br from-[#0A2E2E] to-[#0D6B5E] flex items-center justify-center">
        <span className="font-display text-4xl font-bold text-[#FBF8F3] tracking-wide">
          {founder.initials}
        </span>
      </div>
    );
  }

  return (
    <div className="aspect-[4/3] w-full bg-white overflow-hidden">
      <img
        src={founder.photo}
        alt={`${founder.name} — ${founder.role} at ${COMPANY_INFO.name}`}
        className="w-full h-full object-cover object-top"
        loading="lazy"
        onError={() => setImgFailed(true)}
      />
    </div>
  );
}

export default function LegalPages({
  page,
  onNavigate,
}: {
  page: LegalPageId;
  onNavigate: (tab: string) => void;
}) {
  const updated = COMPANY_INFO.lastUpdatedLegal;

  const navTabs: Array<{ id: LegalPageId; label: string; icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'about', label: 'About & Team', icon: Info },
    { id: 'pricing', label: 'Pricing', icon: Layers },
    { id: 'privacy', label: 'Privacy Policy', icon: Lock },
    { id: 'terms', label: 'Terms of Service', icon: FileText },
    { id: 'disclaimer', label: 'Disclaimer', icon: AlertTriangle },
    { id: 'contact', label: 'Contact', icon: Mail },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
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

      <article className="bg-white dark:bg-[#101818] border border-[#0A2E2E]/12 dark:border-white/10 rounded-3xl p-6 sm:p-10 shadow-sm space-y-7">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 dark:border-white/10 pb-5 flex-wrap">
          <BrandLogo
            size={42}
            showWordmark
            subtitle={`${COMPANY_INFO.hostname} • Railway Workforce SaaS`}
          />
          <span className="text-[11px] font-mono font-semibold text-[#5C625F] dark:text-[#98A29E]">
            Last Updated: {updated}
          </span>
        </div>

        {/* ABOUT & FOUNDING TEAM */}
        {page === 'about' && (
          <div className="space-y-8 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <section className="space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E4F2ED] dark:bg-teal-950/60 text-[#0A2E2E] dark:text-teal-300 text-[11px] font-bold uppercase tracking-wider">
                <Sparkles size={12} /> Cloud Workforce SaaS • Founded {COMPANY_INFO.foundedYear}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0A2E2E] dark:text-white tracking-tight">
                About {COMPANY_INFO.name}
              </h1>
              <p className="text-sm sm:text-base text-[#3D4B49] dark:text-slate-300 max-w-3xl">
                <strong>{COMPANY_INFO.name}</strong> ({COMPANY_INFO.hostname}) is a scalable,
                digital-first <strong>Software-as-a-Service (SaaS)</strong> platform built in{' '}
                <strong>{COMPANY_INFO.hqLocation}</strong> to modernize mutual transfer matching,
                travelling allowance billing, and official bilingual paperwork for Indian Railways
                personnel across all <strong>18 zones and 70+ divisions</strong>.
              </p>
              <p className="text-xs sm:text-sm text-[#5C625F] dark:text-[#98A29E] max-w-3xl">
                {COMPANY_INFO.businessModelStatement} We deliver automated web software directly
                to employees and railway office teams.
              </p>
            </section>

            {/* Core SaaS Modules */}
            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[#0A2E2E] dark:text-white">
                Platform Software Suite
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                {[
                  {
                    icon: Users,
                    title: 'Mutual Transfer & Multi-Way Chain Engine',
                    desc: 'Automated 2-way, 3-way & 4-way closed-loop matching across zones, divisions, cadres, and reservation rosters with Live Voice Sahayak (Hindi/English) and real-time zone demand analytics.',
                  },
                  {
                    icon: FileSpreadsheet,
                    title: '7th CPC TA & Contingency Billing Studio',
                    desc: 'Deterministic IST (Asia/Kolkata) timeline & RBE-aligned rule engine generating verified G.A. 31 and Western Railway Excel (.xlsx), PDF, and ZIP claim packages with duplicate & advance validation.',
                  },
                  {
                    icon: FilePenLine,
                    title: 'Official Letter, Memo & Rajbhasha Studio',
                    desc: 'Bilingual Hindi/English drafting workspace for Memos, Office Notes, Proposals, Circulars & D.O. Letters with OCR scan-to-reply, searchable A4 PDF, and editable Word (.docx) exports.',
                  },
                  {
                    icon: CheckCircle2,
                    title: 'Official Paperwork & Eligibility Tools',
                    desc: '7 printable A4 PDF proformas (Joint Annexure-A, IREM Para 226 Undertaking, 3-Way Chain, NOC requests), Seniority & 7th CPC Pay Calculator, and automated eligibility checks.',
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.title}
                      className="rounded-2xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 dark:border-white/10 p-5 space-y-1.5"
                    >
                      <div className="font-bold text-[#0A2E2E] dark:text-teal-300 flex items-center gap-2">
                        <Icon size={16} /> {card.title}
                      </div>
                      <p className="text-xs text-[#5C625F] dark:text-[#98A29E] leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Cloud Architecture & Technical Scale */}
            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[#0A2E2E] dark:text-white">
                Cloud Architecture &amp; Technical Scale
              </h2>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                {[
                  {
                    title: 'Multi-Way Transfer Matching Graph APIs',
                    desc: 'Automated 2-way, 3-way, and 4-way closed-loop traversal across 18 Indian Railways zones, 70+ divisions, grade pays, and reservation rosters.',
                  },
                  {
                    title: 'Deterministic IST Financial Engine',
                    desc: 'Rule-driven Asia/Kolkata timeline arithmetic aligned with Railway Board circulars, plus cached-formula Excel (.xlsx), PDF, and ZIP claim generation.',
                  },
                  {
                    title: 'Cloud AI & Multimodal Document Processing',
                    desc: 'Hindi/English voice query routing and OCR scan-to-reply official drafting for Memos, Office Notes, Proposals, and Rajbhasha correspondence.',
                  },
                  {
                    title: 'Security & Compliance Architecture',
                    desc: 'HTTPS/TLS transit, HSTS preload, strict CSP, guest phone masking, salted password hashing, DTLS WebRTC chat, and DPDP Act 2023 user deletion controls.',
                  },
                ].map((pillar) => (
                  <div
                    key={pillar.title}
                    className="rounded-2xl border border-[#0A2E2E]/10 dark:border-white/10 bg-white dark:bg-[#141F1F] p-4 space-y-1"
                  >
                    <div className="font-bold text-[#0A2E2E] dark:text-teal-300 flex items-center gap-1.5">
                      <ShieldCheck size={14} className="shrink-0" /> {pillar.title}
                    </div>
                    <p className="text-[#5C625F] dark:text-[#98A29E] leading-relaxed">
                      {pillar.desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Founding / Leadership Team */}
            <section className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#0A2E2E] dark:text-white">
                  Leadership Team
                </h2>
                <p className="text-xs sm:text-sm text-[#5C625F] dark:text-[#98A29E] mt-1">
                  The co-founders building and scaling {COMPANY_INFO.name}.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {FOUNDING_TEAM.map((founder) => (
                  <div
                    key={founder.id}
                    className="rounded-2xl border border-[#0A2E2E]/12 dark:border-white/10 bg-white dark:bg-[#141F1F] overflow-hidden shadow-xs flex flex-col"
                  >
                    <FounderAvatar founder={founder} />
                    <div className="p-4 flex flex-col flex-1 gap-2.5">
                      <div>
                        <h3 className="font-bold text-base text-[#0A2E2E] dark:text-white leading-snug">
                          {founder.name}
                        </h3>
                        <p className="text-xs font-bold text-[#C85A26] dark:text-amber-400 mt-0.5">
                          {founder.role}
                        </p>
                        <p className="inline-flex items-center gap-1 text-[11px] text-[#5C625F] dark:text-[#98A29E] mt-1">
                          <MapPin size={11} /> {founder.location}
                        </p>
                      </div>
                      <p className="text-xs text-[#4B5856] dark:text-slate-300 leading-relaxed flex-1">
                        {founder.shortBio}
                      </p>
                      <div className="pt-2.5 border-t border-slate-100 dark:border-white/10 space-y-1.5">
                        <a
                          href={`mailto:${founder.email}`}
                          className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#0D6B5E] dark:text-teal-300 hover:underline break-all"
                        >
                          <Mail size={12} className="shrink-0" /> {founder.email}
                        </a>
                        {founder.linkedinUrl && (
                          <div>
                            <a
                              href={founder.linkedinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A66C2] dark:text-sky-400 hover:underline"
                            >
                              LinkedIn Profile <ExternalLink size={11} />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Company Overview */}
            <section className="rounded-2xl bg-[#0A2E2E] text-[#FBF8F3] p-6 sm:p-7 space-y-4">
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#5FE3BE]">
                <Building2 size={14} /> Company Overview
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div>
                  <div className="text-white/60 uppercase tracking-wider text-[10px] font-bold">
                    Headquarters
                  </div>
                  <div className="font-semibold mt-1">{COMPANY_INFO.hqLocation}</div>
                </div>
                <div>
                  <div className="text-white/60 uppercase tracking-wider text-[10px] font-bold">
                    Founded
                  </div>
                  <div className="font-semibold mt-1 flex items-center gap-1">
                    <Calendar size={12} /> {COMPANY_INFO.foundedYear}
                  </div>
                </div>
                <div>
                  <div className="text-white/60 uppercase tracking-wider text-[10px] font-bold">
                    Product Stage
                  </div>
                  <div className="font-semibold mt-1">{COMPANY_INFO.productStage}</div>
                </div>
                <div>
                  <div className="text-white/60 uppercase tracking-wider text-[10px] font-bold">
                    Official Contact
                  </div>
                  <a
                    href={`mailto:${COMPANY_INFO.supportEmail}`}
                    className="font-mono font-semibold text-[#5FE3BE] hover:underline mt-1 inline-block"
                  >
                    {COMPANY_INFO.supportEmail}
                  </a>
                </div>
              </div>
              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-white/75 max-w-xl">
                  Built with HTTPS/TLS encryption, guest phone masking, salted password hashing,
                  and alignment with India&apos;s DPDP Act, 2023.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('pricing')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5FE3BE] text-[#061D1D] text-xs font-extrabold cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    Pricing &amp; Model <ArrowRight size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('privacy')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-white text-xs font-bold cursor-pointer hover:bg-white/15 transition-colors"
                  >
                    Privacy Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('contact')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-white text-xs font-bold cursor-pointer hover:bg-white/15 transition-colors"
                  >
                    Contact Us
                  </button>
                </div>
              </div>
            </section>

            <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
              <strong>Independence Notice:</strong> {COMPANY_INFO.name} is an independent software
              product and is not affiliated with, endorsed by, or operated by the Ministry of
              Railways, Indian Railways, IRCTC, or the official HRMS portal. Official applications
              must always be submitted through Indian Railways HRMS and your Personnel Branch.
            </p>
          </div>
        )}

        {/* PRICING & SAAS BUSINESS MODEL */}
        {page === 'pricing' && (
          <div className="space-y-8 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <section className="space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E4F2ED] dark:bg-teal-950/60 text-[#0A2E2E] dark:text-teal-300 text-[11px] font-bold uppercase tracking-wider">
                <Layers size={12} /> Transparent Freemium SaaS
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0A2E2E] dark:text-white tracking-tight">
                Pricing &amp; Business Model
              </h1>
              <p className="text-sm sm:text-base text-[#3D4B49] dark:text-slate-300 max-w-3xl">
                Every live feature on <strong>{COMPANY_INFO.name}</strong> is currently free during
                Early Access. Optional commercial Pro and API / Office Workspace plans below outline
                our planned sustainability model once paid billing launches — with zero hidden fees
                and no brokerage commissions.
              </p>
            </section>

            <div className="rounded-2xl bg-[#E4F2ED]/80 dark:bg-teal-950/40 border border-[#0D6B5E]/25 dark:border-teal-700/40 p-4 sm:p-5 flex items-start gap-3">
              <CheckCircle2 size={18} className="text-[#0D6B5E] dark:text-teal-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs sm:text-sm">
                <div className="font-extrabold text-[#0A2E2E] dark:text-teal-200">
                  Current Status: 100% Free Early Access (No Checkout Active Yet)
                </div>
                <p className="text-[#33413F] dark:text-slate-300 leading-relaxed">
                  {COMPANY_INFO.billingStatusNotice}
                </p>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-5">
              {PRICING_TIERS.map((tier) => {
                const isLive = tier.status === 'live';
                return (
                  <div
                    key={tier.id}
                    className={`rounded-2xl p-6 flex flex-col border ${
                      isLive
                        ? 'bg-[#0A2E2E] text-[#FBF8F3] border-[#0A2E2E] shadow-lg'
                        : 'bg-[#FBF8F3] dark:bg-white/[0.04] border-[#0A2E2E]/12 dark:border-white/10'
                    }`}
                  >
                    <div className="space-y-2 pb-4 border-b border-current/10">
                      <span
                        className={`inline-block text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                          isLive
                            ? 'bg-[#5FE3BE] text-[#061D1D]'
                            : 'bg-[#E4F2ED] dark:bg-teal-950/60 text-[#0A2E2E] dark:text-teal-300'
                        }`}
                      >
                        {tier.badge}
                      </span>
                      <h2 className="font-display text-xl font-bold">{tier.name}</h2>
                      <div className="flex items-baseline gap-1.5 pt-1">
                        <span className="font-display text-3xl font-bold">{tier.priceLabel}</span>
                        <span
                          className={`text-xs ${
                            isLive ? 'text-white/70' : 'text-[#5C625F] dark:text-[#98A29E]'
                          }`}
                        >
                          {tier.periodLabel}
                        </span>
                      </div>
                      <p
                        className={`text-xs leading-relaxed ${
                          isLive ? 'text-white/80' : 'text-[#5C625F] dark:text-[#98A29E]'
                        }`}
                      >
                        {tier.description}
                      </p>
                    </div>

                    <ul className="space-y-2.5 py-5 text-xs flex-1">
                      {tier.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <CheckCircle2
                            size={14}
                            className={`shrink-0 mt-0.5 ${
                              isLive ? 'text-[#5FE3BE]' : 'text-[#0D6B5E] dark:text-teal-400'
                            }`}
                          />
                          <span className={isLive ? 'text-white/90' : ''}>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(tier.ctaAction === 'register' ? 'explore' : 'contact')
                      }
                      className={`w-full py-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-opacity hover:opacity-90 ${
                        isLive
                          ? 'bg-[#5FE3BE] text-[#061D1D]'
                          : 'bg-[#0A2E2E] text-white dark:bg-teal-500 dark:text-[#061D1D]'
                      }`}
                    >
                      {tier.ctaLabel}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Explicit Business Model Clarity */}
            <section className="rounded-2xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 dark:border-white/10 p-6 space-y-3">
              <h2 className="font-display text-xl font-bold text-[#0A2E2E] dark:text-white flex items-center gap-2">
                <Building2 size={20} className="text-[#0D6B5E]" /> Our Business Model
              </h2>
              <p className="text-xs sm:text-sm text-[#3D4B49] dark:text-slate-300 leading-relaxed">
                <strong>{COMPANY_INFO.businessModelStatement}</strong> All functionality is built
                and operated as reusable multi-tenant cloud software accessible directly through any
                modern browser.
              </p>
              <div className="grid sm:grid-cols-3 gap-4 pt-2 text-xs">
                <div className="rounded-xl bg-white dark:bg-[#141F1F] border border-[#0A2E2E]/8 dark:border-white/10 p-4 space-y-1">
                  <div className="font-bold text-[#0A2E2E] dark:text-teal-300">
                    1. Freemium Core SaaS
                  </div>
                  <p className="text-[#5C625F] dark:text-[#98A29E]">
                    Free core mutual transfer search, basic TA calculations, and PDF forms drive
                    organic adoption across all 18 zones.
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#141F1F] border border-[#0A2E2E]/8 dark:border-white/10 p-4 space-y-1">
                  <div className="font-bold text-[#0A2E2E] dark:text-teal-300">
                    2. Optional Pro Subscriptions
                  </div>
                  <p className="text-[#5C625F] dark:text-[#98A29E]">
                    Planned individual subscription for high-volume OCR scan-to-reply, AI bill
                    parsing, priority match alerts, and extended history.
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#141F1F] border border-[#0A2E2E]/8 dark:border-white/10 p-4 space-y-1">
                  <div className="font-bold text-[#0A2E2E] dark:text-teal-300">
                    3. Team &amp; Usage-Based Tiers
                  </div>
                  <p className="text-[#5C625F] dark:text-[#98A29E]">
                    Planned multi-clerk office workspaces and metered cloud API capacity for
                    establishment sections and high-throughput billing workflows.
                  </p>
                </div>
              </div>
            </section>

            {/* Pricing FAQ */}
            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[#0A2E2E] dark:text-white flex items-center gap-2">
                <HelpCircle size={20} className="text-[#0D6B5E]" /> Frequently Asked Questions
              </h2>
              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                {[
                  {
                    q: 'Do you charge anything or collect payments right now?',
                    a: 'No. Zero payment is collected today and there is no active payment gateway or checkout on the site. All live features—mutual transfer matching, TA & Contingency calculation, and Office Letter drafting—are 100% free (₹0) during Early Access under fair-usage limits.',
                  },
                  {
                    q: 'When will paid Pro or API / Office plans launch?',
                    a: 'Optional Pro Individual subscriptions and usage-based API / Office Workspace plans will be introduced only in a future commercial rollout with transparent pricing announced in advance. Core access will remain free.',
                  },
                  {
                    q: 'Do you act as a transfer broker or charge commissions?',
                    a: 'Never. IRMutual is strictly web software. Soliciting fees, commissions, or acting as a broker for railway transfers is strictly prohibited under our Terms of Service.',
                  },
                  {
                    q: 'How is employee data protected or deleted?',
                    a: 'All traffic runs over HTTPS/TLS, guest mobile numbers are masked, and we never sell or rent user data. You can pause or request permanent deletion anytime via support@irmutual.in.',
                  },
                ].map((item) => (
                  <div
                    key={item.q}
                    className="rounded-2xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 dark:border-white/10 p-4 space-y-1.5"
                  >
                    <h3 className="font-bold text-[#0A2E2E] dark:text-white">{item.q}</h3>
                    <p className="text-[#5C625F] dark:text-[#98A29E] leading-relaxed">{item.a}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* PRIVACY POLICY */}
        {page === 'privacy' && (
          <div className="space-y-5 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <h1 className="font-display text-3xl font-bold text-[#0A2E2E] dark:text-white flex items-center gap-2.5">
              <ShieldCheck className="text-[#0D6B5E]" size={28} /> Privacy Policy
            </h1>
            <p className="text-xs font-mono text-[#5C625F] dark:text-[#98A29E]">
              Effective Date: {updated} • Operator: {COMPANY_INFO.name} ({COMPANY_INFO.hqLocation})
            </p>
            <p>
              Your privacy matters to us. This Privacy Policy explains how{' '}
              <strong>{COMPANY_INFO.name} ({COMPANY_INFO.hostname})</strong> collects, processes,
              stores, and protects information across our Mutual Transfer, TA &amp; Contingency
              Studio, and Official Letter Studio modules in alignment with India&apos;s{' '}
              <strong>Digital Personal Data Protection (DPDP) Act, 2023</strong>.
            </p>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                1. Information We Collect
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
                <li>
                  <strong>Account &amp; Transfer Profile:</strong> Name, HRMS ID, mobile number,
                  current zone, division, station, department, designation, grade pay, reservation
                  category, medical category, and preferred transfer locations you choose to submit.
                </li>
                <li>
                  <strong>TA &amp; Contingency Studio Inputs:</strong> Employee bill header fields,
                  journey timestamps, expense line items, and optional saved bill history you
                  generate and store in your account.
                </li>
                <li>
                  <strong>Official Letter Studio &amp; OCR Scans:</strong> Draft text, office
                  profile defaults, and document images/PDFs you upload for OCR scan-to-reply
                  drafting. Uploaded scan payloads are processed ephemerally solely to extract text
                  and generate your requested draft.
                </li>
                <li>
                  <strong>Messaging, Alerts &amp; Security Logs:</strong> Optional in-app messages,
                  match alert preferences, and minimal technical security logs (rate-limiting and
                  abuse-prevention records).
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                2. Cloud Infrastructure &amp; Third-Party Processing
              </h2>
              <p className="text-xs sm:text-sm">
                To operate a reliable, low-latency SaaS platform, {COMPANY_INFO.name} uses trusted
                third-party cloud infrastructure providers strictly as data processors:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
                <li>
                  <strong>Managed Cloud Web Hosting:</strong> Serves the web application and APIs
                  over encrypted HTTPS/TLS transit.
                </li>
                <li>
                  <strong>Encrypted Managed Cloud Database:</strong> Stores user accounts, mutual
                  transfer listings, saved TA bill history, and office letter drafts with role-based
                  access controls.
                </li>
                <li>
                  <strong>Cloud AI Processing APIs:</strong> Used exclusively when you actively
                  trigger Live Voice Sahayak, automated TA &amp; Contingency text parsing, or
                  Official Letter OCR/drafting assistance.
                </li>
                <li>
                  <strong>Zero Data Selling:</strong> We never sell, rent, or trade employee
                  personal or contact data with marketers, advertisers, or unauthorized brokers.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                3. Security Controls &amp; Contact Masking
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
                <li>
                  <strong>Guest Phone Masking:</strong> Mobile numbers are masked for logged-out
                  visitors to deter automated scraping and spam.
                </li>
                <li>
                  <strong>Password Security:</strong> Account passwords are stored exclusively as
                  salted, one-way cryptographic hashes — never in plain text.
                </li>
                <li>
                  <strong>Encrypted Messaging:</strong> Accepted employee connections support
                  DTLS-encrypted WebRTC peer-to-peer messaging with secure server fallback.
                </li>
                <li>
                  <strong>Hardened HTTP Headers:</strong> Production traffic enforces HSTS, strict
                  Content Security Policy (CSP), anti-framing (
                  <code>X-Frame-Options: DENY</code>), and API rate limits.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                4. Data Retention &amp; Your DPDP Act Rights
              </h2>
              <p className="text-xs sm:text-sm">
                We retain your account and saved records only while your account remains active or
                as needed to provide the service. You have the right to access, correct, pause, or
                permanently delete your data. Mark your listing as{' '}
                <strong>Transfer Completed</strong> anytime inside <em>My Profile</em> to hide it
                immediately from public search, flag inaccurate entries via the Report button, or
                email{' '}
                <a
                  href={`mailto:${COMPANY_INFO.supportEmail}`}
                  className="text-[#0D6B5E] dark:text-teal-300 font-bold underline"
                >
                  {COMPANY_INFO.supportEmail}
                </a>{' '}
                for permanent account and data removal.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                5. Minimal Browser Storage &amp; Privacy Contact
              </h2>
              <p className="text-xs sm:text-sm">
                We use minimal browser local storage strictly for authentication session tokens,
                theme/language preferences (English/Hindi), and your personal HRMS application
                checklist. We do not deploy third-party advertising trackers. For privacy questions
                or grievances, contact{' '}
                <a
                  href={`mailto:${COMPANY_INFO.supportEmail}`}
                  className="text-[#0D6B5E] dark:text-teal-300 font-bold underline"
                >
                  {COMPANY_INFO.supportEmail}
                </a>{' '}
                ({COMPANY_INFO.hqLocation}).
              </p>
            </section>
          </div>
        )}

        {/* TERMS OF SERVICE */}
        {page === 'terms' && (
          <div className="space-y-5 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <h1 className="font-display text-3xl font-bold text-[#0A2E2E] dark:text-white flex items-center gap-2.5">
              <Scale className="text-[#0D6B5E]" size={28} /> Terms of Service
            </h1>
            <p className="text-xs font-mono text-[#5C625F] dark:text-[#98A29E]">
              Effective Date: {updated} • Service: {COMPANY_INFO.name} ({COMPANY_INFO.hostname})
            </p>
            <p>
              These Terms of Service govern your access to and use of the{' '}
              <strong>{COMPANY_INFO.name} ({COMPANY_INFO.hostname})</strong> web application and
              associated cloud tools. By using the platform, you agree to these terms.
            </p>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                1. SaaS Scope (&ldquo;As Is&rdquo; &amp; &ldquo;As Available&rdquo;)
              </h2>
              <p className="text-xs sm:text-sm">
                {COMPANY_INFO.name} provides digital software tools covering (a) Mutual Transfer
                discovery and 2-way/3-way chain matching, (b) deterministic 7th CPC TA &amp;
                Contingency calculation and export, and (c) bilingual official correspondence
                drafting and PDF/DOCX exports. Services are provided on an &ldquo;as is&rdquo; and
                &ldquo;as available&rdquo; basis and may evolve with new features or updates.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                2. Eligibility &amp; Acceptable Use
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
                <li>
                  <strong>Genuine Details Only:</strong> Mutual transfer listings must reflect real
                  requests with accurate zone, division, post, grade pay, and roster category
                  information.
                </li>
                <li>
                  <strong>Zero Brokers, Fees or Solicitation:</strong> Charging fees, soliciting
                  payments, acting as an unauthorized broker, or impersonating railway officials is
                  strictly prohibited and results in immediate account suspension.
                </li>
                <li>
                  <strong>No Abusive or Illegal Activity:</strong> Automated scraping, reverse
                  engineering, spam, uploading unlawful content, or attempting to bypass security
                  controls or access other users&apos; accounts is prohibited.
                </li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                3. Fair Usage &amp; API Rate Limits
              </h2>
              <p className="text-xs sm:text-sm">
                To maintain fast, reliable availability for all users, automated requests, AI
                parsing, OCR document scanning, and bulk exports are subject to reasonable
                fair-usage quotas and server-side rate limits.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                4. Independent Verification &amp; Official Authority
              </h2>
              <p className="text-xs sm:text-sm">
                Always verify mutual partner service records, HRMS IDs, reservation roster
                eligibility, TA/Contingency entitlements, and official correspondence formats
                against applicable Railway Board circulars and with your Controlling Officer / Sr.
                DPO before submitting officially. {COMPANY_INFO.name} does not guarantee transfer
                approval or claim sanction.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                5. Intellectual Property Ownership
              </h2>
              <p className="text-xs sm:text-sm">
                All platform software, calculation engines, UI design, branding, and templates
                belong to {COMPANY_INFO.name}. You retain ownership of the personal profile data,
                drafts, and documents you submit or generate using the platform.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                6. Moderation &amp; Limitation of Liability
              </h2>
              <p className="text-xs sm:text-sm">
                We reserve the right to edit, pause, or remove duplicate, outdated, inaccurate, or
                reported listings to preserve platform quality. To the fullest extent permitted by
                applicable law, {COMPANY_INFO.name} and its founders shall not be liable for
                indirect, incidental, or consequential damages arising from reliance on generated
                drafts, informational match scores, or service interruptions.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-bold text-base text-[#0A2E2E] dark:text-white">
                7. Legal &amp; Compliance Contact
              </h2>
              <p className="text-xs sm:text-sm">
                For legal notices, compliance inquiries, or terms questions, email{' '}
                <a
                  href={`mailto:${COMPANY_INFO.supportEmail}`}
                  className="text-[#0D6B5E] dark:text-teal-300 font-bold underline"
                >
                  {COMPANY_INFO.supportEmail}
                </a>{' '}
                — {COMPANY_INFO.name}, {COMPANY_INFO.hqLocation}.
              </p>
            </section>
          </div>
        )}

        {/* DISCLAIMER */}
        {page === 'disclaimer' && (
          <div className="space-y-5 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <h1 className="font-display text-3xl font-bold text-[#0A2E2E] dark:text-white flex items-center gap-2.5">
              <AlertTriangle className="text-[#C85A26]" size={28} /> Official Disclaimer
            </h1>
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 text-xs sm:text-sm text-amber-950 dark:text-amber-100 font-medium">
              <strong>{COMPANY_INFO.name} ({COMPANY_INFO.hostname})</strong> is an independent,
              unofficial software platform created to assist Indian Railways employees. We are{' '}
              <strong>NOT affiliated with, endorsed by, or operated by</strong> the Ministry of
              Railways, Indian Railways, Railway Board, IRCTC, or the official HRMS portal (
              <code>hrms.indianrail.gov.in</code>).
            </div>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm">
              <li>
                Final mutual transfer eligibility, seniority fixation, reversion consent, and
                reservation roster protection are strictly governed by official Railway Board
                circulars (IREM Vol-I Para 226, RBE 131/2017, RBE 22/2018, RBE 08/2019, etc.).
              </li>
              <li>
                TA &amp; Contingency calculations, Annexure-A PDF proformas, and drafted office
                letters are productivity aids — always verify exact rates, rules, and
                division-specific formats with your Controlling Officer / Sr. DPO before submission.
              </li>
              <li>
                Never share your official HRMS password, OTP, or bank details with anyone you meet
                online.
              </li>
            </ul>
          </div>
        )}

        {/* CONTACT & SUPPORT */}
        {page === 'contact' && (
          <div className="space-y-7 text-sm leading-relaxed text-[#1D2B2A] dark:text-slate-200">
            <section className="space-y-2">
              <h1 className="font-display text-3xl font-bold text-[#0A2E2E] dark:text-white flex items-center gap-2.5">
                <Mail className="text-[#0D6B5E]" size={28} /> Contact, Support &amp; Grievance Desk
              </h1>
              <p className="text-xs sm:text-sm text-[#3D4B49] dark:text-slate-300 max-w-2xl">
                Questions about {COMPANY_INFO.name}, data removal requests, Early Access team
                workspaces, or partnership inquiries? Reach our team directly using our official
                domain email below.
              </p>
            </section>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 dark:border-white/10 p-5 space-y-2">
                <div className="font-bold text-[#0A2E2E] dark:text-teal-300 flex items-center gap-2">
                  <Mail size={16} /> Official Support Email
                </div>
                <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
                  For account help, permanent data deletion, billing/team inquiries, or grievance
                  redressal:
                </p>
                <a
                  href={`mailto:${COMPANY_INFO.supportEmail}`}
                  className="inline-block font-mono text-sm font-bold text-[#0D6B5E] dark:text-teal-300 underline break-all"
                >
                  {COMPANY_INFO.supportEmail}
                </a>
              </div>

              <div className="rounded-2xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 dark:border-white/10 p-5 space-y-2">
                <div className="font-bold text-[#0A2E2E] dark:text-teal-300 flex items-center gap-2">
                  <Clock size={16} /> Support Hours
                </div>
                <p className="text-xs text-[#3D4B49] dark:text-slate-300 font-semibold">
                  {COMPANY_INFO.supportHours}
                </p>
                <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
                  Expected response: {COMPANY_INFO.responseTime}. Never send passwords or OTPs by
                  email.
                </p>
              </div>

              <div className="rounded-2xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 dark:border-white/10 p-5 space-y-2">
                <div className="font-bold text-[#0A2E2E] dark:text-teal-300 flex items-center gap-2">
                  <MapPin size={16} /> Headquarters
                </div>
                <p className="text-xs text-[#3D4B49] dark:text-slate-300 font-semibold">
                  {COMPANY_INFO.name}
                </p>
                <p className="text-xs text-[#5C625F] dark:text-[#98A29E]">
                  {COMPANY_INFO.hqLocation}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#C85A26] hover:underline cursor-pointer pt-1"
                >
                  <Flag size={11} /> Use Report (⚑) in Directory →
                </button>
              </div>
            </div>

            {/* Direct Policy Links */}
            <section className="flex flex-wrap gap-2 pt-1">
              {[
                { label: 'About & Founding Team', tab: 'about' },
                { label: 'Pricing & Business Model', tab: 'pricing' },
                { label: 'Privacy Policy', tab: 'privacy' },
                { label: 'Terms of Service', tab: 'terms' },
                { label: 'Disclaimer', tab: 'disclaimer' },
              ].map((link) => (
                <button
                  key={link.tab}
                  type="button"
                  onClick={() => onNavigate(link.tab)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0A2E2E]/12 dark:border-white/12 bg-white dark:bg-white/[0.03] text-xs font-bold text-[#0A2E2E] dark:text-teal-300 hover:bg-[#E4F2ED]/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {link.label} <ArrowRight size={12} />
                </button>
              ))}
            </section>

            {/* Leadership Verification Strip */}
            <section className="pt-5 border-t border-slate-100 dark:border-white/10 space-y-3">
              <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
                Leadership Verification
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                {FOUNDING_TEAM.map((founder) => (
                  <div
                    key={founder.id}
                    className="rounded-xl border border-[#0A2E2E]/10 dark:border-white/10 bg-[#FBF8F3] dark:bg-white/[0.03] p-3.5 flex items-center gap-3"
                  >
                    <img
                      src={founder.photo}
                      alt={founder.name}
                      className="w-11 h-11 rounded-full object-cover object-top bg-white border border-[#0A2E2E]/10 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0A2E2E] dark:text-white truncate">
                        {founder.name}
                      </div>
                      <div className="text-[10.5px] font-semibold text-[#C85A26] dark:text-amber-400 truncate">
                        {founder.role}
                      </div>
                      <div className="text-[10px] text-[#5C625F] dark:text-[#98A29E] truncate">
                        {founder.location}
                        {founder.linkedinUrl ? (
                          <>
                            {' · '}
                            <a
                              href={founder.linkedinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0A66C2] dark:text-sky-400 font-semibold hover:underline"
                            >
                              LinkedIn
                            </a>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </article>
    </div>
  );
}
