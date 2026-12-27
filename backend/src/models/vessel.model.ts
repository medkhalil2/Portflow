import mongoose, { Document, Schema } from 'mongoose';
import { VesselType, VesselTypeValues } from '@port-management/shared';

export interface IVessel extends Document {
  imo: string;
  name: string;
  loa: number; // Length overall in meters
  beam: number; // Beam in meters
  draft: number; // Max draft in meters
  type: VesselType;
  operatorId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const vesselSchema = new Schema<IVessel>(
  {
    imo: {
      type: String,
      required: true,
      unique: true,
      match: [/^\d{7}$/, 'IMO must be 7 digits'],
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    loa: {
      type: Number,
      required: true,
      min: 1,
      max: 500,
    },
    beam: {
      type: Number,
      required: true,
      min: 1,
      max: 100,
    },
    draft: {
      type: Number,
      required: true,
      min: 0.1,
      max: 30,
    },
    type: {
      type: String,
      enum: VesselTypeValues,
      required: true,
    },
    operatorId: {
      type: Schema.Types.ObjectId,
      ref: 'ShippingLine',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const Vessel = mongoose.model<IVessel>('Vessel', vesselSchema);