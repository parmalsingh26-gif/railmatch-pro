import mongoose, { Document, Schema } from 'mongoose';

export interface IOfficeLetter extends Document {
  userId: mongoose.Types.ObjectId;
  folder: 'GEN' | 'IW' | 'OW';
  docType: string;
  customDocType?: string;
  orgType: string;
  customHeader?: string;
  bilingualHeader?: boolean;
  language: string;
  tone: string;
  letterNo: string;
  letterDate: string;
  senderName: string;
  designation: string;
  receiverName: string;
  receiverAddress: string;
  subject: string;
  reference?: string;
  roughPoints?: string;
  finalContent: string;
  enclosures?: string;
  copyTo?: string;
  status: 'Draft' | 'Final';
  priority?: 'Normal' | 'Immediate' | 'Most Immediate' | 'Time-Bound' | 'Confidential';
  dueDate?: string;
  dispatchStatus?: 'Pending' | 'Dispatched' | 'Replied' | 'Closed';
  dispatchMode?: 'eOffice' | 'Email' | 'Post' | 'Speed Post' | 'By Hand';
  fileNo?: string;
  isFavorite: boolean;
  isDeletedForUser: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const officeLetterSchema = new Schema<IOfficeLetter>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    folder: { type: String, enum: ['GEN', 'IW', 'OW'], default: 'GEN', index: true },
    docType: { type: String, default: 'Letter', trim: true, maxlength: 40 },
    customDocType: { type: String, default: '', trim: true, maxlength: 80 },
    orgType: { type: String, default: 'None', trim: true, maxlength: 80 },
    customHeader: { type: String, default: '', trim: true, maxlength: 240 },
    bilingualHeader: { type: Boolean, default: true },
    language: { type: String, default: 'English', trim: true, maxlength: 60 },
    tone: { type: String, default: 'Professional', trim: true, maxlength: 40 },
    letterNo: { type: String, default: '', trim: true, maxlength: 120, index: true },
    letterDate: { type: String, default: '', trim: true, maxlength: 40 },
    senderName: { type: String, default: '', trim: true, maxlength: 120 },
    designation: { type: String, default: '', trim: true, maxlength: 140 },
    receiverName: { type: String, default: '', trim: true, maxlength: 160 },
    receiverAddress: { type: String, default: '', trim: true, maxlength: 300 },
    subject: { type: String, required: true, trim: true, maxlength: 300 },
    reference: { type: String, default: '', trim: true, maxlength: 300 },
    roughPoints: { type: String, default: '', maxlength: 20000 },
    finalContent: { type: String, required: true, maxlength: 120000 },
    enclosures: { type: String, default: '', maxlength: 2000 },
    copyTo: { type: String, default: '', maxlength: 2000 },
    status: { type: String, enum: ['Draft', 'Final'], default: 'Draft' },
    priority: {
      type: String,
      enum: ['Normal', 'Immediate', 'Most Immediate', 'Time-Bound', 'Confidential'],
      default: 'Normal',
    },
    dueDate: { type: String, default: '', trim: true, maxlength: 30 },
    dispatchStatus: {
      type: String,
      enum: ['Pending', 'Dispatched', 'Replied', 'Closed'],
      default: 'Pending',
    },
    dispatchMode: {
      type: String,
      enum: ['eOffice', 'Email', 'Post', 'Speed Post', 'By Hand'],
      default: 'eOffice',
    },
    fileNo: { type: String, default: '', trim: true, maxlength: 120 },
    isFavorite: { type: Boolean, default: false },
    isDeletedForUser: { type: Boolean, default: false },
  },
  {
    timestamps: true,
  }
);

officeLetterSchema.index({ userId: 1, isDeletedForUser: 1, createdAt: -1 });

export const OfficeLetter: mongoose.Model<IOfficeLetter> =
  (mongoose.models.OfficeLetter as mongoose.Model<IOfficeLetter>) ||
  mongoose.model<IOfficeLetter>('OfficeLetter', officeLetterSchema);
