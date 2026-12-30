import mongoose, { Document, Schema } from 'mongoose';

export interface ITABillHistory extends Document {
  userId: string;
  totalAmount: number;
  taAmount: number;
  contingencyAmount: number;
  taAdvance?: number;
  previousPayments?: number;
  netPayable?: number;
  recoveryAmount?: number;
  validationSummary?: {
    hasErrors: boolean;
    hasWarnings: boolean;
    ruleId?: string | null;
    warningCount?: number;
  };
  journeyCount: number;
  contingencyCount: number;
  employeeName: string;
  designation: string;
  department: string;
  pfNo: string;
  monthYear: string;
  billFormat: 'GA31' | 'WR';
  billStatus?: 'Draft' | 'Submitted' | 'Accounts Passed' | 'Credited';
  voucherNo?: string;
  submittedDate?: string;
  remarks?: string;
  generatedDate: Date;
  snapshot?: {
    profile: Record<string, any>;
    travelData: {
      ta_bill: any[];
      contingency_bill: any[];
    };
  };
  createdAt: Date;
  updatedAt: Date;
}

const taBillHistorySchema = new Schema<ITABillHistory>(
  {
    userId: { type: String, required: true, index: true },
    totalAmount: { type: Number, default: 0 },
    taAmount: { type: Number, default: 0 },
    contingencyAmount: { type: Number, default: 0 },
    taAdvance: { type: Number, default: 0 },
    previousPayments: { type: Number, default: 0 },
    netPayable: { type: Number, default: 0 },
    recoveryAmount: { type: Number, default: 0 },
    validationSummary: {
      hasErrors: { type: Boolean, default: false },
      hasWarnings: { type: Boolean, default: false },
      ruleId: { type: String, default: null },
      warningCount: { type: Number, default: 0 },
    },
    journeyCount: { type: Number, default: 0 },
    contingencyCount: { type: Number, default: 0 },
    employeeName: { type: String, default: '' },
    designation: { type: String, default: '' },
    department: { type: String, default: '' },
    pfNo: { type: String, default: '' },
    monthYear: { type: String, default: '' },
    billFormat: { type: String, enum: ['GA31', 'WR'], default: 'GA31' },
    billStatus: {
      type: String,
      enum: ['Draft', 'Submitted', 'Accounts Passed', 'Credited'],
      default: 'Draft',
    },
    voucherNo: { type: String, default: '', trim: true, maxlength: 60 },
    submittedDate: { type: String, default: '', trim: true, maxlength: 30 },
    remarks: { type: String, default: '', trim: true, maxlength: 300 },
    generatedDate: { type: Date, default: Date.now },
    snapshot: {
      profile: { type: Schema.Types.Mixed },
      travelData: { type: Schema.Types.Mixed },
    },
  },
  { timestamps: true }
);

taBillHistorySchema.index({ userId: 1, generatedDate: -1 });

export const TABillHistory: mongoose.Model<ITABillHistory> =
  (mongoose.models.TABillHistory as mongoose.Model<ITABillHistory>) ||
  mongoose.model<ITABillHistory>('TABillHistory', taBillHistorySchema);
