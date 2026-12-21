import mongoose, { Document, Schema } from 'mongoose';

export interface IMessage extends Document {
  connectionId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  text: string;
  isRead: boolean;
  createdAt: Date;
}

const messageSchema = new Schema<IMessage>(
  {
    connectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Connection', required: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, maxlength: 1500 },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

messageSchema.index({ connectionId: 1, createdAt: 1 });
messageSchema.index({ connectionId: 1, isRead: 1, senderId: 1 });

export const Message = mongoose.model<IMessage>('Message', messageSchema);
