import mongoose, { Document, Schema } from 'mongoose';

export interface IOfficeTemplate extends Document {
  userId: mongoose.Types.ObjectId | null;
  title: string;
  category: string;
  docType: string;
  subject: string;
  roughPoints: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const officeTemplateSchema = new Schema<IOfficeTemplate>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, default: 'General', trim: true, maxlength: 40 },
    docType: { type: String, default: 'Letter', trim: true, maxlength: 40 },
    subject: { type: String, default: '', trim: true, maxlength: 300 },
    roughPoints: { type: String, default: '', maxlength: 10000 },
    isDefault: { type: Boolean, default: false, index: true },
  },
  {
    timestamps: true,
  }
);

export const OfficeTemplate: mongoose.Model<IOfficeTemplate> =
  (mongoose.models.OfficeTemplate as mongoose.Model<IOfficeTemplate>) ||
  mongoose.model<IOfficeTemplate>('OfficeTemplate', officeTemplateSchema);
