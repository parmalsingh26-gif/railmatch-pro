import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  FileCheck2,
  Loader2,
  Share2,
  CheckCircle2,
  Lock,
  Phone,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '../context/UserContext';
import { apiFetch } from '../lib/api';
import { downloadOrShareTransferPoster } from '../lib/posterGenerator';
import type { TransferCardData } from './TransferCard';

export default function ListingDetailView({
  listingId,
  onBack,
  onRequireAuth,
  onDraftAnnexure,
  onExploreRoute,
}: {
  listingId: string;
  onBack: () => void;
  onRequireAuth: (mode: 'login' | 'register', reason?: string) => void;
  onDraftAnnexure: (item: TransferCardData) => void;
  onExploreRoute: (query: string) => void;
}) {
  const { user } = useUser();
  const [item, setItem] = useState<TransferCardData | null>(null);
  const [routeQuery, setRouteQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiFetch(`/api/community/listing/${listingId}`).then(({ ok, data }) => {
      if (ok && data?.listing) {
        setItem(data.listing);
        setRouteQuery(data.routeQuery || `${data.listing.division || data.listing.zone}`);
      } else {
        setError(data?.message || 'This transfer listing is no longer active or could not be found.');
      }
      setLoading(false);
    });
  }, [listingId, user]);

  const handleCopyLink = () => {
    const url = `${window.location.origin}/listing/${listingId}`;
    navigator.clipboard.writeText(url).catch(() => {});
    toast.success('Direct share link copied!');
  };

  const handleSharePoster = async () => {
    if (!item) return;
    try {
      const res = await downloadOrShareTransferPoster(item, 'share');
      toast.success(res === 'shared' ? 'Poster shared!' : 'Poster PNG downloaded!');
    } catch {
      toast.error('Could not generate poster PNG.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center text-[#5C625F] space-y-2">
        <Loader2 size={26} className="animate-spin mx-auto text-[#0D6B5E]" />
        <div className="text-sm font-medium">Loading transfer listing…</div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="max-w-xl mx-auto py-12 text-center glass-porcelain rounded-3xl p-8 space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#0A2E2E] dark:text-white">
          Listing Not Available
        </h1>
        <p className="text-sm text-[#5C625F]">{error}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 rounded-xl bg-[#0A2E2E] text-white text-xs font-bold cursor-pointer"
        >
          Browse Active Listings
        </button>
      </div>
    );
  }

  const wantedText =
    (item.wantedDivisions && item.wantedDivisions.length > 0
      ? item.wantedDivisions.join(', ')
      : (item.wantedZones || []).join(', ')) || 'Any Zone';

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A2E2E] dark:text-teal-300 hover:underline cursor-pointer"
      >
        <ArrowLeft size={14} /> Back to Explore
      </button>

      <div className="bg-white dark:bg-[#101818] border border-[#0A2E2E]/15 dark:border-white/10 rounded-3xl overflow-hidden shadow-lg">
        <div className="bg-[#0A2E2E] px-6 py-5 text-[#FBF8F3] flex items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-300">
              <CheckCircle2 size={12} /> {item.isVerified ? 'Verified Employee' : 'Active Listing'}
            </div>
            <h1 className="text-2xl font-extrabold mt-1">{item.name}</h1>
            {item.hrmsId && (
              <div className="font-mono text-xs text-[#CBE0DC]">HRMS: {item.hrmsId}</div>
            )}
          </div>
          <span className="px-3 py-1 rounded-full bg-white/15 font-mono text-xs font-bold">
            GP ₹{item.gradePay}
          </span>
        </div>

        <div className="p-6 space-y-5">
          {/* Corridor */}
          <div className="rounded-2xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase text-[#5C625F]">Current Posting</div>
              <div className="text-lg font-extrabold text-[#0A2E2E] dark:text-white">{item.division || item.zone}</div>
              <div className="text-xs text-[#0D6B5E] dark:text-teal-300 font-semibold">{item.zone}</div>
              {item.station && item.station !== 'Unspecified' && (
                <div className="text-xs text-[#5C625F] mt-0.5">Station: {item.station}</div>
              )}
            </div>
            <div className="w-9 h-9 rounded-full bg-[#0D6B5E] text-white flex items-center justify-center shrink-0">
              <ArrowRight size={18} />
            </div>
            <div className="sm:text-right">
              <div className="text-[10px] font-mono font-bold uppercase text-[#C85A26]">Wanted Location</div>
              <div className="text-lg font-extrabold text-[#0A2E2E] dark:text-white">{wantedText}</div>
              {item.wantedZones?.length > 0 && item.wantedDivisions?.length ? (
                <div className="text-xs text-[#5C625F]">{item.wantedZones.join(', ')}</div>
              ) : null}
            </div>
          </div>

          {/* Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            {[
              ['Post', item.post],
              ['Department', item.department],
              ['Grade Pay', `₹${item.gradePay}`],
              ['Category', item.category],
            ].map(([lbl, val]) => (
              <div key={lbl} className="rounded-xl bg-[#FBF8F3] dark:bg-white/[0.04] border border-[#0A2E2E]/10 p-3">
                <div className="text-[10px] font-mono uppercase text-[#5C625F]">{lbl}</div>
                <div className="font-bold text-[#0A2E2E] dark:text-white mt-0.5 truncate">{val}</div>
              </div>
            ))}
          </div>

          {/* Contact */}
          <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-4 flex items-center justify-between gap-3 flex-wrap">
            {user && item.contactMobile && !item.contactMobile.includes('*') ? (
              <>
                <div className="flex items-center gap-2 font-mono font-bold text-emerald-900 dark:text-emerald-200">
                  <Phone size={16} /> {item.contactMobile}
                </div>
                <a
                  href={`tel:${item.contactMobile}`}
                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                >
                  Call Now
                </a>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  <Lock size={15} />
                  {user ? 'Connect via HRMS chat or check profile.' : 'Sign in free to unlock contact number.'}
                </div>
                {!user && (
                  <button
                    type="button"
                    onClick={() => onRequireAuth('register', 'Sign in free to unlock employee contact details.')}
                    className="px-4 py-2 rounded-xl bg-[#0A2E2E] text-white text-xs font-bold cursor-pointer"
                  >
                    Unlock Contact
                  </button>
                )}
              </>
            )}
          </div>

          {/* Actions */}
          <div className="grid sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onDraftAnnexure(item)}
              className="py-3 px-4 rounded-xl bg-[#C85A26] hover:opacity-90 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileCheck2 size={15} /> Draft Joint Annexure-A PDF
            </button>
            <button
              type="button"
              onClick={() => onExploreRoute(routeQuery)}
              className="py-3 px-4 rounded-xl bg-[#0A2E2E] hover:bg-[#0D6B5E] text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Search size={15} /> Find Matching &amp; 3-Way Chains
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="py-2.5 px-4 rounded-xl glass-chip text-[#0A2E2E] dark:text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Copy size={14} /> Copy Direct Share Link
            </button>
            <button
              type="button"
              onClick={handleSharePoster}
              className="py-2.5 px-4 rounded-xl glass-chip text-[#0A2E2E] dark:text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Share2 size={14} /> Download / Share Poster PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
