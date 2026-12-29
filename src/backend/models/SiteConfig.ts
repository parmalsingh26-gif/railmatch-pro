import mongoose, { Document, Schema } from 'mongoose';
import { isDbConnected } from '../config/db';
import { cache } from '../services/cacheService';

export interface FeaturedCorridor {
  label: string;
  query: string;
  tag: string;
}

export interface SiteConfigData {
  siteName: string;
  siteTagline: string;
  announcement: {
    enabled: boolean;
    text: string;
    tone: 'info' | 'success' | 'warning';
  };
  maintenanceMode: boolean;
  quickSuggestions: string[];
  featuredCorridors: FeaturedCorridor[];
  maskGuestContacts: boolean;
  defaultIncludeNearby: boolean;
  includePoolInChains: boolean;
  listingExpiryDays: number;
  googleSiteVerification: string;
}

export interface ISiteConfig extends Document, SiteConfigData {
  key: string;
  updatedAt: Date;
  createdAt: Date;
}

export const DEFAULT_SITE_CONFIG: SiteConfigData = {
  siteName: 'IRMutual',
  siteTagline: 'irmutual.in • Indian Railways Mutual Transfer Directory',
  announcement: {
    enabled: false,
    text: '',
    tone: 'info',
  },
  maintenanceMode: false,
  quickSuggestions: [
    'Jaipur',
    'Kota to Jaipur ALP',
    'Lucknow Trackman 1800',
    'Mumbai to Patna SM',
    'Delhi Division',
  ],
  featuredCorridors: [
    { label: 'JP ⇄ KOTA', query: 'Jaipur to Kota', tag: 'NWR / WCR' },
    { label: 'NDLS ⇄ LKO', query: 'Delhi to Lucknow', tag: 'NR' },
    { label: 'CSMT ⇄ PNBE', query: 'Mumbai to Patna', tag: 'CR / ECR' },
    { label: 'ADI ⇄ RTM', query: 'Ahmedabad to Ratlam', tag: 'WR' },
    { label: 'HWH ⇄ BSB', query: 'Howrah to Varanasi', tag: 'ER / NR' },
    { label: 'PUNE ⇄ SBC', query: 'Pune to Bengaluru', tag: 'CR / SWR' },
    { label: 'BPL ⇄ JBP', query: 'Bhopal to Jabalpur', tag: 'WCR' },
    { label: 'NGP ⇄ SC', query: 'Nagpur to Secunderabad', tag: 'CR / SCR' },
    { label: 'AII ⇄ JP', query: 'Ajmer to Jaipur', tag: 'NWR' },
    { label: 'DLI ⇄ MB', query: 'Delhi to Moradabad', tag: 'NR' },
  ],
  maskGuestContacts: true,
  defaultIncludeNearby: true,
  includePoolInChains: true,
  listingExpiryDays: 1825,
  googleSiteVerification: '',
};

const siteConfigSchema = new Schema<ISiteConfig>(
  {
    key: { type: String, unique: true, default: 'main', immutable: true },
    siteName: { type: String, default: DEFAULT_SITE_CONFIG.siteName, trim: true, maxlength: 60 },
    siteTagline: { type: String, default: DEFAULT_SITE_CONFIG.siteTagline, trim: true, maxlength: 140 },
    announcement: {
      enabled: { type: Boolean, default: false },
      text: { type: String, default: '', trim: true, maxlength: 280 },
      tone: { type: String, enum: ['info', 'success', 'warning'], default: 'info' },
    },
    maintenanceMode: { type: Boolean, default: false },
    quickSuggestions: {
      type: [String],
      default: DEFAULT_SITE_CONFIG.quickSuggestions,
    },
    featuredCorridors: {
      type: [
        {
          _id: false,
          label: { type: String, required: true, trim: true, maxlength: 40 },
          query: { type: String, required: true, trim: true, maxlength: 80 },
          tag: { type: String, default: '', trim: true, maxlength: 24 },
        },
      ],
      default: DEFAULT_SITE_CONFIG.featuredCorridors,
    },
    maskGuestContacts: { type: Boolean, default: true },
    defaultIncludeNearby: { type: Boolean, default: true },
    includePoolInChains: { type: Boolean, default: true },
    listingExpiryDays: { type: Number, default: 1825, min: 15, max: 3650 },
    googleSiteVerification: { type: String, default: '', trim: true, maxlength: 140 },
  },
  { timestamps: true }
);

export const SiteConfig = mongoose.model<ISiteConfig>('SiteConfig', siteConfigSchema);

export async function getSiteConfig(): Promise<SiteConfigData> {
  const cached = cache.get<SiteConfigData>('config:main');
  if (cached) return cached;

  if (!isDbConnected()) {
    return DEFAULT_SITE_CONFIG;
  }

  try {
    const doc = await SiteConfig.findOne({ key: 'main' }).maxTimeMS(4000).lean();
    const merged: SiteConfigData = {
      siteName:
        !doc?.siteName || doc.siteName === 'RailMatch Pro'
          ? DEFAULT_SITE_CONFIG.siteName
          : doc.siteName,
      siteTagline:
        !doc?.siteTagline || doc.siteTagline === 'Indian Railways Mutual Transfer Directory'
          ? DEFAULT_SITE_CONFIG.siteTagline
          : doc.siteTagline,
      announcement: {
        enabled: Boolean(doc?.announcement?.enabled),
        text: doc?.announcement?.text || '',
        tone: (doc?.announcement?.tone as 'info' | 'success' | 'warning') || 'info',
      },
      maintenanceMode: Boolean(doc?.maintenanceMode),
      quickSuggestions:
        Array.isArray(doc?.quickSuggestions) && doc.quickSuggestions.length > 0
          ? doc.quickSuggestions
          : DEFAULT_SITE_CONFIG.quickSuggestions,
      featuredCorridors:
        Array.isArray(doc?.featuredCorridors) && doc.featuredCorridors.length > 0
          ? doc.featuredCorridors
          : DEFAULT_SITE_CONFIG.featuredCorridors,
      maskGuestContacts: doc?.maskGuestContacts ?? DEFAULT_SITE_CONFIG.maskGuestContacts,
      defaultIncludeNearby: doc?.defaultIncludeNearby ?? DEFAULT_SITE_CONFIG.defaultIncludeNearby,
      includePoolInChains: doc?.includePoolInChains ?? DEFAULT_SITE_CONFIG.includePoolInChains,
      listingExpiryDays:
        typeof doc?.listingExpiryDays === 'number'
          ? Math.max(15, Math.min(3650, doc.listingExpiryDays))
          : DEFAULT_SITE_CONFIG.listingExpiryDays,
      googleSiteVerification: doc?.googleSiteVerification || '',
    };
    cache.set('config:main', merged, 60_000);
    return merged;
  } catch {
    return DEFAULT_SITE_CONFIG;
  }
}
