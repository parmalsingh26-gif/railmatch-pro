import mongoose, { Document, Schema } from 'mongoose';

export interface IAuditLog extends Document {
  actorId?: mongoose.Types.ObjectId;
  actorHrmsId: string;
  action: string;
  target?: string;
  meta?: Record<string, any>;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actorHrmsId: { type: String, required: true, index: true },
    action: { type: String, required: true, index: true },
    target: { type: String },
    meta: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
