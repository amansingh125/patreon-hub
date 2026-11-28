import mongoose, { Document, Model, Schema } from 'mongoose';

export type PaymentStatus = 'created' | 'paid' | 'failed';

export interface IPayment extends Document {
  creatorUsername: string;
  supporterName: string;
  supporterMessage: string;
  amount: number;
  currency: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  status: PaymentStatus;
  date: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    creatorUsername: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    supporterName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    supporterMessage: {
      type: String,
      default: '',
      trim: true,
      maxlength: 280,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      default: '',
    },
    razorpaySignature: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['created', 'paid', 'failed'],
      default: 'created',
      index: true,
    },
    date: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

export const Payment: Model<IPayment> =
  mongoose.models.Payment || mongoose.model<IPayment>('Payment', paymentSchema);
