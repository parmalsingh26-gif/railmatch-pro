import mongoose, { Document, Schema } from 'mongoose';

export interface ISearchAlert extends Document {
  userId: mongoose.Types.ObjectId;
  hrmsId: string;
  label: string;
  query: string;
  fromZone?: string;
  fromDivision?: string;
  toZone?: string;
  toDivision?: string;
  department?: string;
  post?: string;
  gradePay?: string;
  category?: string;
  isActive: boolean;
  matchCount: number;
  lastMatchedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const searchAlertSchema = new Schema<ISearchAlert>(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    hrmsId: { type: String, required: true, uppercase: true, trim: true },
    label: { type: String, required: true, trim: true, maxlength: 120 },
    query: { type: String, required: true, trim: true, maxlength: 160 },
    fromZone: { type: String, trim: true, default: '' },
    fromDivision: { type: String, trim: true, default: '' },
    toZone: { type: String, trim: true, default: '' },
    toDivision: { type: String, trim: true, default: '' },
    department: { type: String, trim: true, default: '' },
    post: { type: String, trim: true, default: '' },
    gradePay: { type: String, trim: true, default: '' },
    category: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
    matchCount: { type: Number, default: 0 },
    lastMatchedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

searchAlertSchema.index({ isActive: 1, toZone: 1, fromZone: 1 });
searchAlertSchema.index({ userId: 1, isActive: 1 });

export const SearchAlert = mongoose.model<ISearchAlert>('SearchAlert', searchAlertSchema);
