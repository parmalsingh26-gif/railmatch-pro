import { z } from 'zod';
import { MEDICAL_CATEGORIES, RECRUITMENT_TYPES, SOCIAL_CATEGORIES } from '../../data/railwayMasterData';

const hrmsIdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{5,10}$/, 'HRMS ID must be 5–10 alphanumeric characters (e.g. ABCXYZ)');

const mobileSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(100, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one number');

export const loginSchema = z.object({
  hrmsId: hrmsIdSchema,
  password: z.string().min(1, 'Password is required').max(100),
  adminPin: z.string().trim().max(64).optional(),
});

export const onboardSchema = z.object({
  hrmsId: hrmsIdSchema,
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  mobile: mobileSchema,
  password: passwordSchema,
  zone: z.string().trim().min(1, 'Zone is required').max(60),
  division: z.string().trim().min(1, 'Division is required').max(60),
  station: z.string().trim().min(1, 'Station is required').max(60),
  department: z.string().trim().min(1, 'Department is required').max(60),
  post: z.string().trim().min(1, 'Post is required').max(80),
  gradePay: z.string().trim().min(1, 'Grade Pay is required').max(20),
  category: z.enum(SOCIAL_CATEGORIES),
  appointedAgainstCategory: z.enum(SOCIAL_CATEGORIES).optional(),
  recruitmentType: z.enum(RECRUITMENT_TYPES).optional().default('Direct Recruitment (RRB/RRC)'),
  medicalCategory: z.enum(MEDICAL_CATEGORIES).optional().default('B1'),
  educationalQualifications: z.array(z.string().trim().max(40)).max(10).optional().default([]),
  probationCompleted: z.boolean().optional().default(true),
  isPwBD: z.boolean().optional().default(false),
  spouseGround: z.boolean().optional().default(false),
  hasQuarters: z.boolean().optional().default(false),
  initialGradePay: z.string().trim().max(20).optional(),
  initialPost: z.string().trim().max(80).optional(),
  isPromoted: z.boolean().optional().default(false),
  wantedZones: z.array(z.string().trim().min(1).max(60)).min(1, 'Select at least one wanted zone').max(18),
  wantedDivisions: z.array(z.string().trim().max(60)).max(20).optional().default([]),
  wantedStations: z.array(z.string().trim().max(60)).max(20).optional().default([]),
  acceptTerms: z.boolean().optional().default(true),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  mobile: mobileSchema.optional(),
  zone: z.string().trim().min(1).max(60).optional(),
  division: z.string().trim().min(1).max(60).optional(),
  station: z.string().trim().min(1).max(60).optional(),
  department: z.string().trim().min(1).max(60).optional(),
  post: z.string().trim().min(1).max(80).optional(),
  gradePay: z.string().trim().min(1).max(20).optional(),
  category: z.enum(SOCIAL_CATEGORIES).optional(),
  appointedAgainstCategory: z.enum(SOCIAL_CATEGORIES).optional(),
  recruitmentType: z.enum(RECRUITMENT_TYPES).optional(),
  medicalCategory: z.enum(MEDICAL_CATEGORIES).optional(),
  educationalQualifications: z.array(z.string().trim().max(40)).max(10).optional(),
  probationCompleted: z.boolean().optional(),
  isPwBD: z.boolean().optional(),
  spouseGround: z.boolean().optional(),
  hasQuarters: z.boolean().optional(),
  hasPendingVigilanceOrDAR: z.boolean().optional(),
  isPromoted: z.boolean().optional(),
  initialGradePay: z.string().trim().max(20).optional(),
  initialPost: z.string().trim().max(80).optional(),
  wantedZones: z.array(z.string().trim().min(1).max(60)).min(1).max(18).optional(),
  wantedDivisions: z.array(z.string().trim().max(60)).max(20).optional(),
  wantedStations: z.array(z.string().trim().max(60)).max(20).optional(),
  isActive: z.boolean().optional(),
});

export const connectionCreateSchema = z.object({
  targetHrmsId: hrmsIdSchema,
  matchType: z.enum(['2-way', '3-way', '4-way', 'direct']).optional().default('2-way'),
  matchId: z.string().trim().max(120).optional(),
  message: z.string().trim().max(500).optional(),
  reversionAccepted: z.boolean().optional().default(false),
});

export const connectionRespondSchema = z.object({
  action: z.enum(['accept', 'decline', 'cancel', 'share_contact']),
});

export const sendMessageSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(1500, 'Message too long'),
});

export const saveMatchSchema = z.object({
  matchData: z.object({
    id: z.string().trim().min(1).max(200),
    type: z.string().trim().min(1).max(20),
    matchScore: z.number().min(0).max(100),
    cycle: z.array(z.any()).min(2).max(4),
  }),
  note: z.string().trim().max(500).optional(),
});

export const bulkImportItemSchema = z.object({
  hrmsId: z.string().trim().max(20).optional(),
  name: z.string().trim().min(1).max(80).default('Imported User'),
  mobile: z.string().trim().max(15).optional(),
  zone: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((v) => (!v || v.toLowerCase() === 'unspecified' ? 'None' : v)),
  division: z.string().trim().max(60).optional().default('Unspecified'),
  station: z.string().trim().max(60).optional().default('Unspecified'),
  department: z.string().trim().min(1).max(60),
  post: z.string().trim().max(80).optional().default('Unspecified'),
  gradePay: z.string().trim().min(1).max(20),
  category: z.enum(SOCIAL_CATEGORIES).optional().default('UR'),
  wantedZones: z.array(z.string().trim().max(60)).max(18).optional().default([]),
  wantedDivisions: z.array(z.string().trim().max(60)).max(20).optional().default([]),
  wantedStations: z.array(z.string().trim().max(60)).max(20).optional().default([]),
});

export const bulkImportSchema = z.object({
  requests: z.array(bulkImportItemSchema).min(1).max(250),
});

export const communityPostItemSchema = z.object({
  contentHash: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v ? String(v).trim().slice(0, 128) : undefined)),
  dedupKey: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v ? String(v).trim().slice(0, 128) : undefined)),
  source: z
    .string()
    .nullable()
    .optional()
    .transform((v) =>
      v && ['whatsapp', 'telegram', 'facebook', 'manual'].includes(v)
        ? (v as 'whatsapp' | 'telegram' | 'facebook' | 'manual')
        : 'whatsapp'
    ),
  sourceGroup: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim().slice(0, 120) : 'Railway Mutual Group')),
  senderName: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim().slice(0, 80) : 'Railway Employee')),
  contactMobile: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v ? String(v).trim().slice(0, 15) : '')),
  hrmsId: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v ? String(v).trim().slice(0, 12) : '')),
  zone: z
    .string()
    .nullable()
    .optional()
    .transform((v) => {
      const cleaned = v ? v.trim().slice(0, 60) : '';
      return !cleaned || cleaned.toLowerCase() === 'unspecified' ? 'None' : cleaned;
    }),
  division: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim().slice(0, 60) : 'Unspecified')),
  station: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim().slice(0, 60) : 'Unspecified')),
  department: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim().slice(0, 60) : 'Operating (Traffic)')),
  post: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim().slice(0, 80) : 'Unspecified')),
  gradePay: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim().slice(0, 20) : '1800')),
  category: z
    .string()
    .nullable()
    .optional()
    .transform((v) => {
      const upper = String(v || 'UR').toUpperCase().trim();
      return (SOCIAL_CATEGORIES as readonly string[]).includes(upper)
        ? (upper as (typeof SOCIAL_CATEGORIES)[number])
        : 'UR';
    }),
  wantedZones: z
    .array(z.any())
    .nullable()
    .optional()
    .transform((arr) =>
      Array.isArray(arr)
        ? arr
            .map((s) => String(s || '').trim().slice(0, 60))
            .filter(Boolean)
            .slice(0, 18)
        : []
    ),
  wantedDivisions: z
    .array(z.any())
    .nullable()
    .optional()
    .transform((arr) =>
      Array.isArray(arr)
        ? arr
            .map((s) => String(s || '').trim().slice(0, 60))
            .filter(Boolean)
            .slice(0, 30)
        : []
    ),
  wantedStations: z
    .array(z.any())
    .nullable()
    .optional()
    .transform((arr) =>
      Array.isArray(arr)
        ? arr
            .map((s) => String(s || '').trim().slice(0, 60))
            .filter(Boolean)
            .slice(0, 30)
        : []
    ),
  rawMessage: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim().slice(0, 2000) : 'Imported mutual transfer post')),
  confidence: z
    .number()
    .nullable()
    .optional()
    .transform((v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 70)),
  postedAt: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v ? String(v) : undefined)),
});

export const communityImportSchema = z.object({
  posts: z.array(communityPostItemSchema).min(1).max(1000),
  refreshExisting: z.boolean().optional().default(false),
});

export const aiChatSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().max(2000),
      })
    )
    .max(20)
    .optional()
    .default([]),
});

export const coverLetterSchema = z.object({
  partnerName: z.string().trim().max(80).optional(),
  partnerHrmsId: z.string().trim().max(20).optional(),
  partnerZone: z.string().trim().max(60).optional(),
  partnerDivision: z.string().trim().max(60).optional(),
  partnerStation: z.string().trim().max(60).optional(),
  partnerPost: z.string().trim().max(80).optional(),
  language: z.enum(['en', 'hi']).optional().default('en'),
});
