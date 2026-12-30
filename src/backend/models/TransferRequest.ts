import mongoose, { Document, Schema } from 'mongoose';
import { SOCIAL_CATEGORIES, type SocialCategory } from '../../data/railwayMasterData';

export interface ITransferRequest extends Document {
  userId: mongoose.Types.ObjectId;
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
  isActive: boolean;
  transferStatus: 'active' | 'paused' | 'completed';
  completedAt?: Date | null;
  autoMatchEnabled?: boolean;
  lastAutoMatchedAt?: Date | null;
  currentStatus: {
    isPromoted: boolean;
    dateOfPromotion?: Date | null;
  };
  probationCompleted: boolean;
  tenureStatus?: {
    isNFRegion: boolean;
    yearsCompleted: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const transferRequestSchema = new Schema<ITransferRequest>(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    zone: { type: String, required: true, trim: true },
    division: { type: String, required: true, trim: true },
    station: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    post: { type: String, required: true, trim: true },
    gradePay: { type: String, required: true, trim: true },
    category: { type: String, enum: SOCIAL_CATEGORIES, required: true },
    wantedZones: [{ type: String, required: true }],
    wantedDivisions: [{ type: String }],
    wantedStations: [{ type: String }],
    isActive: { type: Boolean, default: true },
    transferStatus: {
      type: String,
      enum: ['active', 'paused', 'completed'],
      default: 'active',
      index: true,
    },
    completedAt: { type: Date, default: null },
    autoMatchEnabled: { type: Boolean, default: true },
    lastAutoMatchedAt: { type: Date, default: null },
    currentStatus: {
      isPromoted: { type: Boolean, default: false },
      dateOfPromotion: { type: Date, default: null },
    },
    probationCompleted: { type: Boolean, default: true },
    tenureStatus: {
      isNFRegion: { type: Boolean, default: false },
      yearsCompleted: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
);

// High-scale composite indexes for crores-level matchmaking & search
transferRequestSchema.index({ isActive: 1, department: 1, gradePay: 1, zone: 1 });
transferRequestSchema.index({ isActive: 1, department: 1, gradePay: 1, wantedZones: 1 });
transferRequestSchema.index({ isActive: 1, zone: 1, division: 1 });
transferRequestSchema.index({ isActive: 1, wantedZones: 1 });
transferRequestSchema.index({ userId: 1, isActive: 1 });
transferRequestSchema.index({ isActive: 1, createdAt: -1 });
transferRequestSchema.index({ station: 'text', post: 'text', division: 'text' });

export const TransferRequest = mongoose.model<ITransferRequest>('TransferRequest', transferRequestSchema);
