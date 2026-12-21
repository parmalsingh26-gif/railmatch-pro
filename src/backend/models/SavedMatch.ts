import mongoose, { Document, Schema } from 'mongoose';

export interface ISavedMatch extends Document {
  userId: mongoose.Types.ObjectId;
  matchData: {
    id: string;
    type: string;
    matchScore: number;
    cycle: any[];
  };
  note?: string;
  createdAt: Date;
}

const savedMatchSchema = new Schema<ISavedMatch>(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    matchData: {
      id: { type: String, required: true },
      type: { type: String, required: true },
      matchScore: { type: Number, required: true },
      cycle: [mongoose.Schema.Types.Mixed],
    },
    note: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

savedMatchSchema.index({ userId: 1, 'matchData.id': 1 }, { unique: true });
savedMatchSchema.index({ userId: 1, createdAt: -1 });

export const SavedMatch = mongoose.model<ISavedMatch>('SavedMatch', savedMatchSchema);
