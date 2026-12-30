import mongoose, { Document, Schema } from 'mongoose';
import { MEDICAL_CATEGORIES, RECRUITMENT_TYPES, SOCIAL_CATEGORIES, type MedicalCategory, type RecruitmentType, type SocialCategory } from '../../data/railwayMasterData';

export interface IUser extends Document {
  hrmsId: string;
  name: string;
  mobile: string;
  password?: string;
  status: 'Pending Verification' | 'Verified' | 'Suspended' | 'Imported';
  role: 'user' | 'admin';
  initialAppointment?: {
    date?: Date;
    gradePay?: string;
    post?: string;
    department?: string;
  };
  educationalQualifications: string[];
  recruitmentType?: RecruitmentType;
  medicalCategory?: MedicalCategory;
  appointedAgainstCategory?: SocialCategory;
  isPwBD: boolean;
  spouseGround: boolean;
  hasQuarters: boolean;
  hasPendingVigilanceOrDAR: boolean;
  previousMutualTransferDate?: Date | null;
  isVerified: boolean;
  failedLoginAttempts: number;
  lockUntil?: Date | null;
  lastLoginAt?: Date;
  preferredWorkspace?: 'mutual' | 'ta' | 'office';
  taProfile?: {
    basicPay?: string;
    payLevel?: string;
    pfNo?: string;
    ticketNo?: string;
    passNo?: string;
    headquarter?: string;
    billUnit?: string;
    billFormatPreference?: 'GA31' | 'WR';
    savedRoutes?: Array<{
      id: string;
      label: string;
      trainNo?: string;
      from: string;
      to: string;
      depTime?: string;
      arrTime?: string;
      returnTrainNo?: string;
      returnDepTime?: string;
      returnArrTime?: string;
      purpose?: string;
    }>;
  };
  officeProfile?: {
    defaultOrgType?: string;
    customHeader?: string;
    bilingualHeader?: boolean;
    defaultSenderName?: string;
    defaultDesignation?: string;
    defaultDepartment?: string;
    defaultLetterPrefix?: string;
    signatures?: Array<{ id: string; name: string; designation: string }>;
    endorsementPresets?: Array<{ id: string; label: string; copyToText: string }>;
  };
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    hrmsId: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    password: { type: String, select: false },
    status: {
      type: String,
      enum: ['Pending Verification', 'Verified', 'Suspended', 'Imported'],
      default: 'Pending Verification',
      index: true,
    },
    role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
    initialAppointment: {
      date: { type: Date },
      gradePay: { type: String },
      post: { type: String },
      department: { type: String },
    },
    educationalQualifications: [{ type: String }],
    recruitmentType: {
      type: String,
      enum: RECRUITMENT_TYPES,
      default: 'Direct Recruitment (RRB/RRC)',
    },
    medicalCategory: {
      type: String,
      enum: MEDICAL_CATEGORIES,
      default: 'B1',
    },
    appointedAgainstCategory: {
      type: String,
      enum: SOCIAL_CATEGORIES,
    },
    isPwBD: { type: Boolean, default: false },
    spouseGround: { type: Boolean, default: false },
    hasQuarters: { type: Boolean, default: false },
    hasPendingVigilanceOrDAR: { type: Boolean, default: false },
    previousMutualTransferDate: { type: Date, default: null },
    isVerified: { type: Boolean, default: false },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    lastLoginAt: { type: Date },
    preferredWorkspace: {
      type: String,
      enum: ['mutual', 'ta', 'office'],
      default: 'mutual',
    },
    taProfile: {
      basicPay: { type: String, trim: true, maxlength: 20 },
      payLevel: { type: String, trim: true, maxlength: 20 },
      pfNo: { type: String, trim: true, maxlength: 40 },
      ticketNo: { type: String, trim: true, maxlength: 40 },
      passNo: { type: String, trim: true, maxlength: 40 },
      headquarter: { type: String, trim: true, maxlength: 80 },
      billUnit: { type: String, trim: true, maxlength: 20 },
      billFormatPreference: { type: String, enum: ['GA31', 'WR'], default: 'GA31' },
      savedRoutes: [
        {
          id: { type: String, required: true, trim: true, maxlength: 60 },
          label: { type: String, required: true, trim: true, maxlength: 80 },
          trainNo: { type: String, trim: true, maxlength: 20, default: '' },
          from: { type: String, required: true, trim: true, maxlength: 60 },
          to: { type: String, required: true, trim: true, maxlength: 60 },
          depTime: { type: String, trim: true, maxlength: 10, default: '' },
          arrTime: { type: String, trim: true, maxlength: 10, default: '' },
          returnTrainNo: { type: String, trim: true, maxlength: 20, default: '' },
          returnDepTime: { type: String, trim: true, maxlength: 10, default: '' },
          returnArrTime: { type: String, trim: true, maxlength: 10, default: '' },
          purpose: { type: String, trim: true, maxlength: 160, default: '' },
        },
      ],
    },
    officeProfile: {
      defaultOrgType: { type: String, trim: true, maxlength: 80, default: 'None' },
      customHeader: { type: String, trim: true, maxlength: 240, default: '' },
      bilingualHeader: { type: Boolean, default: true },
      defaultSenderName: { type: String, trim: true, maxlength: 100, default: '' },
      defaultDesignation: { type: String, trim: true, maxlength: 120, default: '' },
      defaultDepartment: { type: String, trim: true, maxlength: 100, default: '' },
      defaultLetterPrefix: { type: String, trim: true, maxlength: 80, default: '' },
      signatures: [
        {
          id: { type: String, required: true, trim: true, maxlength: 60 },
          name: { type: String, required: true, trim: true, maxlength: 100 },
          designation: { type: String, trim: true, maxlength: 120, default: '' },
        },
      ],
      endorsementPresets: [
        {
          id: { type: String, required: true, trim: true, maxlength: 60 },
          label: { type: String, required: true, trim: true, maxlength: 80 },
          copyToText: { type: String, required: true, trim: true, maxlength: 1000 },
        },
      ],
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ createdAt: -1 });
userSchema.index({ status: 1, isVerified: 1 });

export const User = mongoose.model<IUser>('User', userSchema);
