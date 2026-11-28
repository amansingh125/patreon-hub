import mongoose, { Document, Model, Schema } from 'mongoose';

export interface IUser extends Document {
  name: string;
  email: string;
  username: string;
  profileImage: string;
  coverImage: string;
  bio: string;
  tagline: string;
  chaiPrice: number;
  upiId: string;
  upiQrImage: string;
  upiQrData: string;
  upiQrMime: string;
  upiQrUpdatedAt: number;
  githubId: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    email: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9_-]{2,32}$/,
    },
    profileImage: {
      type: String,
      default: '',
      trim: true,
    },
    coverImage: {
      type: String,
      default: '',
      trim: true,
    },
    bio: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    tagline: {
      type: String,
      default: '',
      trim: true,
      maxlength: 140,
    },
    chaiPrice: {
      type: Number,
      default: 50,
      min: 10,
      max: 10000,
    },
    upiId: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
      maxlength: 100,
    },
    upiQrImage: {
      type: String,
      default: '',
      trim: true,
    },
    upiQrData: {
      type: String,
      default: '',
      select: false,
    },
    upiQrMime: {
      type: String,
      default: '',
    },
    upiQrUpdatedAt: {
      type: Number,
      default: 0,
    },
    githubId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', userSchema);
