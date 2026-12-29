import mongoose, { Document, Schema } from 'mongoose';
import { SOCIAL_CATEGORIES, type SocialCategory } from '../../data/railwayMasterData';

export type CommunityPostSource = 'whatsapp' | 'telegram' | 'facebook' | 'manual';

export interface ICommunityPost extends Document {
  contentHash: string;
  dedupKey?: string;
  source: CommunityPostSource;
  sourceGroup: string;
  senderName: string;
  contactMobile?: string;
  hrmsId?: string;
  zone: string;
  division: string;
  station: string;
  department: string;
  post: string;
  gradePay: string;
  category: SocialCategory;
  wantedZones: string[];
  wantedDivisions: string[];
  wantedStations: string[];
  rawMessage: string;
  confidence: number;
  postedAt: Date;
  importedBy?: mongoose.Types.ObjectId;
  isActive: boolean;
  reportCount: number;
  reportedBy: string[];
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const fiveYearsFromNow = () => new Date(Date.now() + 1825 * 24 * 60 * 60 * 1000);

const communityPostSchema = new Schema<ICommunityPost>(
  {
    contentHash: { type: String, required: true, unique: true, index: true },
    dedupKey: { type: String, trim: true, index: true },
    source: {
      type: String,
      enum: ['whatsapp', 'telegram', 'facebook', 'manual'],
      default: 'whatsapp',
      index: true,
    },
    sourceGroup: {
      type: String,
      default: 'Railway Mutual Group',
      trim: true,
      maxlength: 120,
    },
    senderName: { type: String, required: true, trim: true, maxlength: 80 },
    contactMobile: { type: String, trim: true, maxlength: 15 },
    hrmsId: { type: String, uppercase: true, trim: true, maxlength: 12 },
    zone: { type: String, required: true, trim: true, index: true },
    division: { type: String, default: 'Unspecified', trim: true },
    station: { type: String, default: 'Unspecified', trim: true },
    department: { type: String, required: true, trim: true, index: true },
    post: { type: String, default: 'Unspecified', trim: true },
    gradePay: { type: String, required: true, trim: true, index: true },
    category: { type: String, enum: SOCIAL_CATEGORIES, default: 'UR' },
    wantedZones: [{ type: String, trim: true }],
    wantedDivisions: [{ type: String, trim: true }],
    wantedStations: [{ type: String, trim: true }],
    rawMessage: { type: String, required: true, maxlength: 2000 },
    confidence: { type: Number, default: 70, min: 0, max: 100 },
    postedAt: { type: Date, default: Date.now },
    importedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isActive: { type: Boolean, default: true, index: true },
    reportCount: { type: Number, default: 0 },
    reportedBy: [{ type: String }],
    expiresAt: { type: Date, default: fiveYearsFromNow },
  },
  { timestamps: true }
);

// High-scale composite indexes for crores-level community search & reverse-route matching
communityPostSchema.index({ isActive: 1, zone: 1, department: 1, gradePay: 1 });
communityPostSchema.index({ isActive: 1, wantedZones: 1, department: 1, gradePay: 1 });
communityPostSchema.index({ isActive: 1, source: 1, createdAt: -1 });
communityPostSchema.index({ isActive: 1, createdAt: -1 });
communityPostSchema.index({ isActive: 1, postedAt: -1 });
communityPostSchema.index({ isActive: 1, division: 1 });
communityPostSchema.index({ isActive: 1, wantedDivisions: 1 });
communityPostSchema.index({ sourceGroup: 1, postedAt: -1 });
communityPostSchema.index({ isActive: 1, dedupKey: 1 });
communityPostSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
communityPostSchema.index({
  station: 'text',
  division: 'text',
  post: 'text',
  rawMessage: 'text',
  senderName: 'text',
});

export const CommunityPost = mongoose.model<ICommunityPost>('CommunityPost', communityPostSchema);
