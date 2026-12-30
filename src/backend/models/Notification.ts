import mongoose, { Document, Schema } from 'mongoose';

export interface INotificationMeta {
  matchKind?: 'direct' | 'nearby' | '3-way' | '4-way' | 'alert';
  matchScore?: number;
  partnerName?: string;
  partnerZone?: string;
  partnerDivision?: string;
  partnerWanted?: string;
  partnerPost?: string;
  partnerGradePay?: string;
  partnerCategory?: string;
  listingId?: string;
  isNewData?: boolean;
}

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  type: 'match_found' | 'match_request' | 'connection_accepted' | 'message' | 'profile_view' | 'status_update' | 'system';
  title: string;
  message: string;
  isRead: boolean;
  relatedMatchId?: string;
  dedupKey?: string;
  actionTab?: string;
  actionQuery?: string;
  meta?: INotificationMeta;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
      type: String,
      enum: ['match_found', 'match_request', 'connection_accepted', 'message', 'profile_view', 'status_update', 'system'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    isRead: { type: Boolean, default: false },
    relatedMatchId: { type: String },
    dedupKey: { type: String, trim: true },
    actionTab: { type: String, trim: true },
    actionQuery: { type: String, trim: true },
    meta: {
      type: {
        matchKind: { type: String, enum: ['direct', 'nearby', '3-way', '4-way', 'alert'] },
        matchScore: { type: Number },
        partnerName: { type: String },
        partnerZone: { type: String },
        partnerDivision: { type: String },
        partnerWanted: { type: String },
        partnerPost: { type: String },
        partnerGradePay: { type: String },
        partnerCategory: { type: String },
        listingId: { type: String },
        isNewData: { type: Boolean },
      },
      default: undefined,
      _id: false,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, dedupKey: 1 }, { sparse: true });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
