import mongoose, { Document, Schema } from 'mongoose';
import { BerthStatus, Coordinates } from '@port-management/shared';

export interface IBerth extends Document {
  code: string;
  name: string;
  length: number;
  maxDraft: number;
  craneProfile: 'GANTRY' | 'MOBILE' | 'NONE';
  coordinates: Coordinates;
  status: BerthStatus;
  lockedUntil?: Date | null;
  lockToken?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const coordinatesSchema = new Schema<Coordinates>(
  {
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
  },
  { _id: false }
);

const berthSchema = new Schema<IBerth>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 10,
      match: [/^B\d{2,3}$/, 'Berth code must be B followed by 2-3 digits (e.g., B01, B001)'],
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    length: {
      type: Number,
      required: true,
      min: 10,
      max: 500,
    },
    maxDraft: {
      type: Number,
      required: true,
      min: 1,
      max: 30,
    },
    craneProfile: {
      type: String,
      enum: ['GANTRY', 'MOBILE', 'NONE'],
      required: true,
    },
    coordinates: {
      type: coordinatesSchema,
      required: true,
    },
    status: {
      type: String,
      enum: ['FREE', 'OCCUPIED', 'MAINTENANCE'],
      default: 'FREE',
      index: true,
    },
    // Booking lock (see services/berth-booking.service.ts); never sent to clients.
    lockedUntil: { type: Date, default: null, select: false },
    lockToken: { type: String, default: null, select: false },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const Berth = mongoose.model<IBerth>('Berth', berthSchema);