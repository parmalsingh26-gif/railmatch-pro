import mongoose, { Document, Schema } from 'mongoose';

export interface IConnection extends Document {
  requesterId: mongoose.Types.ObjectId;
  recipientId: mongoose.Types.ObjectId;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  matchType: '2-way' | '3-way' | '4-way' | 'direct';
  matchId?: string;
  message?: string;
  reversionAccepted: boolean;
  requesterSharedContact: boolean;
  recipientSharedContact: boolean;
  lastMessageAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const connectionSchema = new Schema<IConnection>(
  {
    requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'cancelled'],
      default: 'pending',
      index: true,
    },
    matchType: {
      type: String,
      enum: ['2-way', '3-way', '4-way', 'direct'],
      default: '2-way',
    },
    matchId: { type: String },
    message: { type: String, maxlength: 500 },
    reversionAccepted: { type: Boolean, default: false },
    requesterSharedContact: { type: Boolean, default: false },
    recipientSharedContact: { type: Boolean, default: false },
    lastMessageAt: { type: Date },
  },
  { timestamps: true }
);

connectionSchema.index({ requesterId: 1, recipientId: 1 }, { unique: true });
connectionSchema.index({ recipientId: 1, status: 1, updatedAt: -1 });
connectionSchema.index({ requesterId: 1, status: 1, updatedAt: -1 });

export const Connection = mongoose.model<IConnection>('Connection', connectionSchema);
