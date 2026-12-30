import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Phone,
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  TrainFront,
  Share2,
  Flag,
  FileCheck2,
  Link2,
  MessageCircle,
  Copy,
} from 'lucide-react';
import { PAY_LEVELS, RAILWAY_ZONES } from '../data/railwayMasterData';
import { SpotlightCard } from './ui/SpotlightCard';
import { cn } from '../lib/cn';
import { useUser } from '../context/UserContext';
import { buildWhatsAppTransferUrl, cleanIndianMobile, copyTextWithToast } from '../lib/contactActions';

export interface TransferCardData {
  id: string;
  listingType: 'hrms' | 'pool';
  badgeLabel: 'Verified' | 'Active';
  name: string;
  hrmsId?: string;
  zone: string;
  division: string;
  station: string;
  department: string;
  post: string;
  gradePay: string;
  category: string;
  wantedZones: string[];
  wantedDivisions?: string[];
  contactMobile?: string;
  phoneLocked?: boolean;
  isVerified?: boolean;
  updatedAt?: string;
  matchReason?: string;
  matchScore?: number;
  matchTier?: 'exact-swap' | 'exact' | 'zone-match' | 'nearby';
  isNearby?: boolean;
}

function getZoneCode(zoneName: string): string {
  const clean = (zoneName || '').trim();
  if (!clean || clean.toLowerCase() === 'none' || clean.toLowerCase() === 'unspecified') {
    return 'NONE';
  }
  const found = RAILWAY_ZONES.find(
    (z) => z.name.toLowerCase() === clean.toLowerCase()
  );
  return found ? found.code : clean.slice(0, 4).toUpperCase();
}

function getPayLevelLabel(gp: string): string {
  const found = PAY_LEVELS.find((p) => p.gradePay === String(gp || '').trim());
  if (!found) return '';
  return found.level.replace(/Level\s+/i, 'L-');
}

function buildWantedTargets(wantedDivisions?: string[], wantedZones?: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const d of wantedDivisions || []) {
    const clean = (d || '').trim();
    if (!clean || clean.toLowerCase() === 'unspecified' || clean.toLowerCase() === 'none') continue;
    const k = clean.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(clean);
    }
  }
  if (out.length === 0) {
    for (const z of wantedZones || []) {
      const clean = (z || '').replace(/\s*Railway$/i, '').trim();
      if (!clean || clean.toLowerCase() === 'unspecified' || clean.toLowerCase() === 'none') continue;
      const k = clean.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        out.push(clean);
      }
    }
  }
  return out.length > 0 ? out : ['Open / Any Zone'];
}

const CITY_CODE_MAP: Record<string, string> = {
  jaipur: 'JP',
  kota: 'KOTA',
  ajmer: 'AII',
  jodhpur: 'JU',
  bikaner: 'BKN',
  delhi: 'NDLS',
  lucknow: 'LKO',
  mumbai: 'BCT',
  patna: 'PNBE',
  danapur: 'DNR',
  howrah: 'HWH',
  sealdah: 'SDAH',
  bhopal: 'BPL',
  jabalpur: 'JBP',
  ahmedabad: 'ADI',
  vadodara: 'BRC',
  ratlam: 'RTM',
  pune: 'PUNE',
  nagpur: 'NGP',
  chennai: 'MAS',
  bengaluru: 'SBC',
  bangalore: 'SBC',
  secunderabad: 'SC',
  hyderabad: 'HYB',
  prayagraj: 'PRYJ',
  allahabad: 'PRYJ',
  varanasi: 'BSB',
  agra: 'AGC',
  jhansi: 'VGLJ',
  ambala: 'UMB',
  moradabad: 'MB',
  bhavnagar: 'BVP',
  rajkot: 'RJT',
};

function getStationCode(station?: string, division?: string, zone?: string): string {
  const cleanStation = (station || '').trim();
  if (cleanStation && !['unspecified', 'none'].includes(cleanStation.toLowerCase())) {
    if (cleanStation.length <= 5 && /^[A-Za-z]+$/.test(cleanStation)) {
      return cleanStation.toUpperCase();
    }
    return cleanStation.slice(0, 4).toUpperCase();
  }
  const cleanDiv = (division || '').trim();
  if (cleanDiv && !['unspecified', 'none'].includes(cleanDiv.toLowerCase())) {
    const key = cleanDiv.toLowerCase();
    for (const [city, code] of Object.entries(CITY_CODE_MAP)) {
      if (key.includes(city)) return code;
    }
    return cleanDiv.slice(0, 4).toUpperCase();
  }
  return getZoneCode(zone || '');
}

type StrengthLevel = 'strong' | 'medium' | 'low' | 'neutral';

function resolveStrength(
  item: TransferCardData,
  compatibilityScore?: number,
  compatibilityEligible?: boolean
): { level: StrengthLevel; score?: number; label: string; stripClass: string; arcColor: string; pillClass: string } {
  const score = typeof compatibilityScore === 'number' ? compatibilityScore : item.matchScore;

  if (compatibilityEligible === false || (typeof score === 'number' && score < 60)) {
    return {
      level: 'low',
      score,
      label: typeof score === 'number' ? `${score}% Check Rules` : 'Check Rules',
      stripClass: 'bg-rose-500',
      arcColor: '#E11D48',
      pillClass:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
    };
  }

  if (item.matchTier === 'exact-swap' || (typeof score === 'number' && score >= 85)) {
    return {
      level: 'strong',
      score,
      label: typeof score === 'number' ? `${score}% Strong` : 'Exact Swap',
      stripClass: 'bg-emerald-500',
      arcColor: '#059669',
      pillClass:
        'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/55 dark:text-emerald-300 dark:border-emerald-700/60',
    };
  }

  if (
    item.isNearby ||
    item.matchTier === 'nearby' ||
    item.matchTier === 'zone-match' ||
    (typeof score === 'number' && score >= 60)
  ) {
    return {
      level: 'medium',
      score,
      label:
        typeof score === 'number'
          ? `${score}% ${item.isNearby || item.matchTier === 'nearby' ? 'Nearby' : 'Good'}`
          : item.isNearby
            ? 'Nearby'
            : 'Zone Match',
      stripClass: 'bg-amber-400',
      arcColor: '#D97706',
      pillClass:
        'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700/60',
    };
  }

  return {
    level: 'neutral',
    score,
    label: '',
    stripClass: 'bg-transparent',
    arcColor: '#0D6B5E',
    pillClass: 'bg-[#E4F2ED] text-[#0A2E2E] border-[#0D6B5E]/20',
  };
}

export const TransferCard: React.FC<{
  item: TransferCardData;
  variant?: 'row' | 'card';
  index?: number;
  isLoggedIn: boolean;
  compatibilityScore?: number;
  compatibilityEligible?: boolean;
  requiresReversion?: boolean;
  onUnlock?: () => void;
  onConnect?: () => void;
  onViewRules?: () => void;
  onSharePoster?: (item: TransferCardData) => void;
  onReport?: (item: TransferCardData) => void;
  onDraftAnnexure?: (item: TransferCardData) => void;
  onCopyLink?: (item: TransferCardData) => void;
  onOpenDetails?: (item: TransferCardData) => void;
}> = React.memo(({
  item,
  variant = 'card',
  isLoggedIn,
  compatibilityScore,
  compatibilityEligible,
  requiresReversion,
  onUnlock,
  onConnect,
  onViewRules,
  onSharePoster,
  onReport,
  onDraftAnnexure,
  onCopyLink,
  onOpenDetails,
}) => {
  const { user, transferRequest } = useUser();
  const fromZoneCode = getZoneCode(item.zone);
  const cleanDiv = (item.division || '').trim();
  const currentDivLabel =
    cleanDiv && !['unspecified', 'none'].includes(cleanDiv.toLowerCase())
      ? cleanDiv
      : fromZoneCode === 'NONE'
        ? 'Unspecified'
        : item.zone.replace(/\s*Railway$/i, '').trim();
  const cleanStation = (item.station || '').trim();
  const currentStationLabel =
    cleanStation &&
    !['unspecified', 'none'].includes(cleanStation.toLowerCase()) &&
    cleanStation.toLowerCase() !== cleanDiv.toLowerCase()
      ? cleanStation
      : '';
  const wantedTargets = buildWantedTargets(item.wantedDivisions, item.wantedZones);
  const payLevelShort = getPayLevelLabel(item.gradePay);
  const fromBigCode = getStationCode(item.station, item.division, item.zone);
  const firstWantedZone = item.wantedZones?.[0] || '';
  const firstWantedDiv = item.wantedDivisions?.[0] || '';
  const toZoneCode = firstWantedZone ? getZoneCode(firstWantedZone) : 'OPEN';
  const toBigCode =
    firstWantedDiv || firstWantedZone
      ? getStationCode('', firstWantedDiv, firstWantedZone)
      : 'ANY';
  void fromBigCode;
  void toBigCode;
  void toZoneCode;

  const cleanMobile =
    isLoggedIn && !item.phoneLocked ? cleanIndianMobile(item.contactMobile) : null;
  const hasUnlockedMobile = Boolean(cleanMobile);
  const waUrl = cleanMobile
    ? buildWhatsAppTransferUrl(
        { ...item, contactMobile: cleanMobile },
        user
          ? {
              name: user.name,
              division: transferRequest?.division,
              zone: transferRequest?.zone,
              post: transferRequest?.post,
              gradePay: transferRequest?.gradePay,
            }
          : null
      )
    : null;

  const strength = resolveStrength(item, compatibilityScore, compatibilityEligible);

  const statusPill = item.isVerified ? (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E4F2ED] text-[#0A2E2E] border border-[#0D6B5E]/20 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-700/50">
      <CheckCircle2 size={11} className="text-[#0D6B5E] dark:text-teal-400" /> Verified
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Active
    </span>
  );

  const actionButton = !isLoggedIn ? (
    <button
      onClick={onUnlock}
      className="btn-shimmer px-3.5 py-2 rounded-xl bg-[#0A2E2E] hover:bg-[#072222] dark:bg-teal-600 dark:hover:bg-teal-500 text-[#FBF8F3] text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0 active:scale-95"
    >
      <Lock size={11} /> View Contact
    </button>
  ) : item.listingType === 'hrms' ? (
    <div className="flex items-center gap-1.5 shrink-0">
      {cleanMobile && (
        <>
          <a
            href={`tel:+91${cleanMobile}`}
            className="p-2 rounded-xl bg-[#0D6B5E]/10 hover:bg-[#0D6B5E]/20 text-[#0D6B5E] dark:text-teal-300 transition-colors"
            title={`Call ${cleanMobile}`}
            aria-label="Call employee"
          >
            <Phone size={13} />
          </a>
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
              title="Chat on WhatsApp"
              aria-label="Chat on WhatsApp"
            >
              <MessageCircle size={13} />
            </a>
          )}
        </>
      )}
      {onConnect && (
        <button
          onClick={onConnect}
          className="btn-shimmer px-3.5 py-2 rounded-xl bg-[#0A2E2E] hover:bg-[#072222] dark:bg-teal-600 dark:hover:bg-teal-500 text-[#FBF8F3] text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0 active:scale-95"
        >
          Connect <ArrowRight size={12} />
        </button>
      )}
    </div>
  ) : hasUnlockedMobile && cleanMobile ? (
    <div className="flex items-center gap-1.5 shrink-0">
      <a
        href={`tel:+91${cleanMobile}`}
        className="btn-shimmer px-3 py-2 rounded-xl bg-[#0D6B5E] hover:bg-[#0A574D] dark:bg-teal-600 text-[#FBF8F3] text-xs font-semibold font-mono tabular-nums flex items-center gap-1 shadow-sm shrink-0 active:scale-95"
        title={`Call ${cleanMobile}`}
      >
        <Phone size={12} /> <span className="hidden sm:inline">{cleanMobile}</span><span className="sm:hidden">Call</span>
      </a>
      {waUrl && (
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 shadow-sm shrink-0 active:scale-95"
          title="Chat on WhatsApp"
          aria-label="Chat on WhatsApp"
        >
          <MessageCircle size={13} />
          <span className="hidden sm:inline">Chat</span>
        </a>
      )}
      <button
        type="button"
        onClick={() => copyTextWithToast(cleanMobile, 'Mobile number')}
        className="glass-chip p-2 rounded-xl text-[#0A2E2E] dark:text-teal-200 hover:bg-white transition-colors cursor-pointer shrink-0"
        title="Copy mobile number"
        aria-label="Copy mobile number"
      >
        <Copy size={13} />
      </button>
    </div>
  ) : (
    <span className="text-[11px] font-semibold text-[#5C625F] dark:text-[#98A29E] shrink-0 px-2">
      Listed
    </span>
  );

  // =========================================================================
  // VARIANT: COMPACT BOARDING-STRIP ROW (Zero motion wrappers -> instant scroll)
  // =========================================================================
  if (variant === 'row') {
    return (
      <div className="transition-transform duration-150 hover:-translate-y-0.5">
        <SpotlightCard
          variant="porcelain"
          className="rounded-2xl pl-0 overflow-hidden"
        >
          <div className="flex items-stretch">
            {strength.level !== 'neutral' && (
              <div className={cn('w-1 shrink-0', strength.stripClass)} aria-hidden="true" />
            )}
            <div className="flex-1 px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 min-w-0 flex-1">
                <div className="inline-flex items-center gap-2 rounded-xl bg-[#F4EFE6] dark:bg-white/[0.05] border border-[#0A2E2E]/8 dark:border-white/10 px-3 py-2 shrink-0 self-start">
                  <span className="text-[11px] font-extrabold tracking-tight text-[#0A2E2E] dark:text-teal-300">
                    Posted: {currentDivLabel} ({fromZoneCode})
                  </span>
                  <ArrowRight size={13} style={{ color: strength.arcColor }} className="shrink-0" />
                  <span className="text-[11px] font-extrabold tracking-tight text-[#0A2E2E] dark:text-teal-300 max-w-[180px] truncate">
                    Wants: {wantedTargets.slice(0, 2).join(', ')}
                    {wantedTargets.length > 2 ? ` +${wantedTargets.length - 2}` : ''}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {onOpenDetails ? (
                      <button
                        type="button"
                        onClick={() => onOpenDetails(item)}
                        className="font-bold text-[#141C1B] dark:text-[#F4F1EA] text-[15px] tracking-tight truncate hover:underline text-left cursor-pointer"
                      >
                        {item.name}
                      </button>
                    ) : (
                      <h3 className="font-bold text-[#141C1B] dark:text-[#F4F1EA] text-[15px] tracking-tight truncate">
                        {item.name}
                      </h3>
                    )}
                    {statusPill}
                    {strength.level !== 'neutral' && strength.label && (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap border tabular-nums',
                          strength.pillClass
                        )}
                      >
                        <span className={cn('w-1.5 h-1.5 rounded-full', strength.stripClass)} />
                        {strength.label}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5C625F] dark:text-[#98A29E]">
                    <span className="font-semibold text-[#141C1B]/85 dark:text-slate-200">
                      {item.post && item.post !== 'Unspecified' ? item.post : item.department}
                    </span>
                    <span className="opacity-40">•</span>
                    <span>{item.department}</span>
                    <span className="opacity-40">•</span>
                    <span className="font-mono font-semibold tabular-nums text-[#0A2E2E] dark:text-teal-300">
                      GP ₹{item.gradePay}
                      {payLevelShort ? ` (${payLevelShort})` : ''}
                    </span>
                    <span className="opacity-40">•</span>
                    <span className="font-mono font-semibold">{item.category}</span>
                  </div>
                  {item.matchReason && (
                    <p className="text-[11px] font-semibold text-[#0D6B5E] dark:text-teal-300 leading-snug">
                      {item.matchReason}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
                {onViewRules && (
                  <button
                    onClick={onViewRules}
                    className="glass-chip px-3 py-2 rounded-xl text-xs font-semibold text-[#141C1B] dark:text-slate-200 hover:bg-white transition-colors cursor-pointer"
                  >
                    Rules
                  </button>
                )}
                {actionButton}
              </div>
            </div>
          </div>
        </SpotlightCard>
      </div>
    );
  }

  // =========================================================================
  // VARIANT: COLOR-CODED SWISS RAIL BOARDING-PASS CARD (Fast CSS hover)
  // =========================================================================
  return (
    <div className="h-full transition-transform duration-200 hover:-translate-y-0.5">
      <SpotlightCard
        variant="porcelain"
        className="rounded-[22px] flex flex-col justify-between h-full group"
      >
        {/* Match Strength Top Color Strip (Green = Strong/Exact, Yellow = Nearby/Good, Rose = Check Rules) */}
        {strength.level !== 'neutral' && (
          <div className={cn('h-1 w-full', strength.stripClass)} aria-hidden="true" />
        )}

        {/* Top Section */}
        <div className="p-5 pb-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {onOpenDetails ? (
                  <button
                    type="button"
                    onClick={() => onOpenDetails(item)}
                    className="font-bold text-[#141C1B] dark:text-[#F4F1EA] text-[15px] tracking-tight truncate hover:underline text-left cursor-pointer"
                  >
                    {item.name}
                  </button>
                ) : (
                  <h3 className="font-bold text-[#141C1B] dark:text-[#F4F1EA] text-[15px] tracking-tight truncate">
                    {item.name}
                  </h3>
                )}
                {statusPill}
              </div>
              <p className="text-xs text-[#5C625F] dark:text-[#98A29E] mt-1 truncate">
                {item.department}
                <span className="mx-1.5 opacity-40">•</span>
                <span className="font-medium text-[#141C1B]/80 dark:text-slate-300">
                  {item.post && item.post !== 'Unspecified' ? item.post : 'Railway Cadre'}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {strength.level !== 'neutral' && strength.label && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums border whitespace-nowrap',
                    strength.pillClass
                  )}
                >
                  {compatibilityEligible === false ? (
                    <ShieldAlert size={11} />
                  ) : requiresReversion ? (
                    <AlertTriangle size={11} />
                  ) : strength.level === 'strong' ? (
                    <ShieldCheck size={11} />
                  ) : (
                    <span className={cn('w-1.5 h-1.5 rounded-full', strength.stripClass)} />
                  )}
                  {strength.label}
                </span>
              )}
            </div>
          </div>

          {/* Clear Plain-Language Route Well: CURRENTLY POSTED → WANTS TO GO */}
          <div className="relative rounded-2xl bg-[#F7F2EA]/85 dark:bg-white/[0.04] border border-[#0A2E2E]/8 dark:border-white/10 px-4 py-3.5">
            <div className="grid grid-cols-[1fr_minmax(64px,88px)_1fr] items-start gap-2">
              <div className="min-w-0">
                <div className="font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-[#5C625F] dark:text-[#98A29E]">
                  Currently Posted
                </div>
                <div className="text-[15px] sm:text-base font-extrabold tracking-tight text-[#0A2E2E] dark:text-[#F4F1EA] leading-snug mt-0.5 break-words">
                  {currentDivLabel}
                </div>
                <div className="font-mono text-[10.5px] font-semibold text-[#5C625F] dark:text-[#98A29E] mt-0.5 leading-snug">
                  {fromZoneCode !== 'NONE' ? `${fromZoneCode} • ${item.zone.replace(/\s*Railway$/i, '').trim()}` : 'Zone Unspecified'}
                  {currentStationLabel ? ` • ${currentStationLabel}` : ''}
                </div>
              </div>

              {/* Color-Coded Curved SVG Rail Arc */}
              <div className="flex flex-col items-center justify-center pt-1">
                <svg
                  viewBox="0 0 100 32"
                  className="w-full h-8 overflow-visible"
                  aria-hidden="true"
                >
                  <path
                    d="M6,22 Q50,2 94,22"
                    fill="none"
                    stroke={strength.arcColor}
                    strokeWidth="2"
                    strokeDasharray={strength.level === 'medium' ? '4 4' : undefined}
                    strokeLinecap="round"
                    opacity="0.78"
                  />
                  <circle cx="6" cy="22" r="3" fill={strength.arcColor} />
                  <circle cx="94" cy="22" r="3" fill={strength.arcColor} />
                  <circle cx="50" cy="12" r="3" fill={strength.arcColor} className="transition-transform duration-300 group-hover:scale-125" />
                </svg>
                <div
                  className="inline-flex items-center gap-0.5 text-[9px] font-mono font-bold uppercase tracking-wider -mt-1 whitespace-nowrap"
                  style={{ color: strength.arcColor }}
                >
                  <TrainFront size={10} /> {item.matchTier === 'exact-swap' ? 'Swap' : 'Wants'}
                </div>
              </div>

              <div className="min-w-0 text-right">
                <div className="font-mono text-[9px] font-bold uppercase tracking-[0.12em]" style={{ color: strength.arcColor }}>
                  Wants to Go
                </div>
                <div className="text-[15px] sm:text-base font-extrabold tracking-tight text-[#0A2E2E] dark:text-[#F4F1EA] leading-snug mt-0.5 break-words">
                  {wantedTargets[0]}
                </div>
                {wantedTargets.length > 1 ? (
                  <div className="flex flex-wrap justify-end gap-1 mt-1">
                    {wantedTargets.slice(1, 3).map((tgt) => (
                      <span
                        key={tgt}
                        className="px-1.5 py-0.5 rounded-md bg-white/90 dark:bg-white/[0.08] border border-[#0A2E2E]/10 dark:border-white/10 text-[10px] font-semibold text-[#141C1B] dark:text-slate-200 leading-none"
                      >
                        {tgt}
                      </span>
                    ))}
                    {wantedTargets.length > 3 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-[#E4F2ED] dark:bg-teal-950/60 text-[10px] font-mono font-bold text-[#0A2E2E] dark:text-teal-300 leading-none">
                        +{wantedTargets.length - 3} more
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="text-[10px] text-[#5C625F] dark:text-[#98A29E] mt-0.5">
                    {wantedTargets[0] === 'Open / Any Zone' ? 'Flexible destination' : 'Preferred transfer'}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Structured 4-Field Details Grid */}
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/8 dark:border-white/10 px-3 py-2 min-w-0">
              <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
                Post / Cadre
              </div>
              <div className="font-bold text-[#141C1B] dark:text-[#F4F1EA] truncate mt-0.5">
                {item.post && item.post !== 'Unspecified' ? item.post : 'Railway Staff'}
              </div>
            </div>
            <div className="rounded-xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/8 dark:border-white/10 px-3 py-2 min-w-0">
              <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
                Department
              </div>
              <div className="font-bold text-[#141C1B] dark:text-[#F4F1EA] truncate mt-0.5">
                {item.department || 'Unspecified'}
              </div>
            </div>
            <div className="rounded-xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/8 dark:border-white/10 px-3 py-2 min-w-0">
              <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
                Grade Pay
              </div>
              <div className="font-mono font-extrabold tabular-nums text-[#0A2E2E] dark:text-teal-300 mt-0.5">
                ₹{item.gradePay}
                {payLevelShort ? <span className="text-[10px] font-semibold text-[#5C625F] dark:text-[#98A29E] ml-1">({payLevelShort})</span> : null}
              </div>
            </div>
            <div className="rounded-xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/8 dark:border-white/10 px-3 py-2 min-w-0">
              <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#5C625F] dark:text-[#98A29E]">
                Category
              </div>
              <div className="font-mono font-extrabold text-[#141C1B] dark:text-[#F4F1EA] mt-0.5">
                {item.category || 'UR'}
              </div>
            </div>
          </div>

          {/* Full Un-truncated Match Reason Strip */}
          {item.matchReason && (
            <div
              className={cn(
                'rounded-xl px-3 py-2 text-[11px] font-semibold leading-snug border flex items-start gap-2',
                strength.level === 'strong'
                  ? 'bg-emerald-50/90 text-emerald-900 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800/60'
                  : strength.level === 'medium'
                    ? 'bg-amber-50/90 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800/60'
                    : 'bg-[#F4EFE6]/80 text-[#33413F] border-[#0A2E2E]/10 dark:bg-white/[0.05] dark:text-slate-200 dark:border-white/10'
              )}
            >
              <span className={cn('w-2 h-2 rounded-full shrink-0 mt-1', strength.stripClass || 'bg-[#0D6B5E]')} />
              <span>{item.matchReason}</span>
            </div>
          )}
        </div>

        {/* Physical Boarding-Pass Perforation */}
        <div className="ticket-perforation mx-0">
          <span aria-hidden="true" className="ticket-notch-left" />
          <span aria-hidden="true" className="ticket-notch-right" />
        </div>

        {/* Footer */}
        <div className="px-5 py-3 flex items-center justify-end gap-1.5 flex-wrap">
            {onDraftAnnexure && (
              <button
                type="button"
                onClick={() => onDraftAnnexure(item)}
                className="glass-chip p-1.5 rounded-xl text-[#C85A26] hover:bg-orange-50 transition-colors cursor-pointer"
                title="Draft Joint Annexure-A PDF with this partner"
                aria-label="Draft Annexure-A PDF"
              >
                <FileCheck2 size={14} />
              </button>
            )}
            {onCopyLink && (
              <button
                type="button"
                onClick={() => onCopyLink(item)}
                className="glass-chip p-1.5 rounded-xl text-[#0D6B5E] dark:text-teal-300 hover:bg-emerald-50 transition-colors cursor-pointer"
                title="Copy direct share link"
                aria-label="Copy listing link"
              >
                <Link2 size={14} />
              </button>
            )}
            {onSharePoster && (
              <button
                type="button"
                onClick={() => onSharePoster(item)}
                className="glass-chip p-1.5 rounded-xl text-[#0A2E2E] dark:text-teal-200 hover:bg-white transition-colors cursor-pointer"
                title="Download / Share Poster PNG"
                aria-label="Share transfer poster"
              >
                <Share2 size={14} />
              </button>
            )}
            {onReport && item.listingType === 'pool' && (
              <button
                type="button"
                onClick={() => onReport(item)}
                className="glass-chip p-1.5 rounded-xl text-[#5C625F] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title="Report outdated / wrong number"
                aria-label="Report listing"
              >
                <Flag size={13} />
              </button>
            )}
            {onViewRules && (
              <button
                onClick={onViewRules}
                className="glass-chip px-3 py-1.5 rounded-xl text-xs font-semibold text-[#141C1B] dark:text-slate-200 hover:bg-white transition-colors cursor-pointer"
              >
                Rules
              </button>
            )}
            {actionButton}
        </div>
      </SpotlightCard>
    </div>
  );
});
TransferCard.displayName = 'TransferCard';
